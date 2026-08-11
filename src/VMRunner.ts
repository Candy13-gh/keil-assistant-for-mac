import * as fs from 'fs';
import * as node_path from 'path';
import * as child_process from 'child_process';
import { File } from '../lib/node_utility/File';
import { ResourceManager } from './ResourceManager';
import { CmdLineHandler } from './CmdLineHandler';

/**
 * VM 转发执行器：
 * 把"本机执行 Uv4Caller"的命令改写为"在 Windows 虚拟机内执行"的远程命令。
 *
 * 职责：
 *  - translatePath:        宿主(Mac)路径 → VM(Windows)路径（前缀替换，路径边界匹配）
 *  - buildGuestCommandLine: 组装客户机命令行（cmd 引号风格）
 *  - buildRemoteCommand:    用 RemoteCommand 模板包装客户机命令（${cmd} 占位符）
 *  - ensureUv4Caller:       拷贝 Uv4Caller.exe 到 <项目>/.vscode/bin/（宿主侧，VM 经共享目录可见）
 */
export class VMRunner {

    private constructor() { }

    /** VM 模式是否已完整配置（RemoteCommand + HostPath + VmPath 均非空） */
    static isConfigured(): boolean {
        const rm = ResourceManager.getInstance();
        return rm.getVMRemoteCommand() !== '' && rm.getVMHostPath() !== '' && rm.getVMVmPath() !== '';
    }

    /**
     * 宿主路径 → VM 路径（前缀替换）。
     * 命中规则：hostPath 等于 HostPath，或以其 + '/' 为前缀（路径边界匹配，避免 /Users/x 误配 /Users/xy）。
     * 结果保留 VM 分隔符（\）。匹配不到返回 undefined。
     */
    static translatePath(hostPath: string): string | undefined {
        const hostRoot = ResourceManager.getInstance().getVMHostPath();
        const vmRoot = ResourceManager.getInstance().getVMVmPath();
        if (hostRoot === '' || vmRoot === '') {
            return undefined;
        }
        const hostPathUnix = hostPath.replace(/\\/g, '/');
        const hostRootUnix = hostRoot.replace(/\\/g, '/').replace(/\/+$/, '');
        const vmRootClean = vmRoot.replace(/[\\/]+$/, '');

        if (hostPathUnix === hostRootUnix) {
            return vmRootClean;
        }
        if (hostPathUnix.startsWith(hostRootUnix + '/')) {
            const remainder = hostPathUnix.substring(hostRootUnix.length).replace(/\//g, '\\');
            return vmRootClean + remainder;
        }
        return undefined;
    }

    /**
     * 组装客户机（Windows）命令行：cmd 引号风格（含空格才加双引号）。
     */
    static buildGuestCommandLine(builderVmPath: string, args: string[]): string {
        const quoted = (s: string) => CmdLineHandler.quoteString(s, '"');
        return quoted(builderVmPath) + ' ' + args.map(quoted).join(' ');
    }

    /**
     * 用 RemoteCommand 模板包装客户机命令（${cmd} 占位符）。
     * 客户机命令以"程序路径 + 参数"数组形式注入：每个元素按宿主 shell（zsh/bash）
     * 单引号包裹后以空格连接，确保 vmrun 把程序路径和各参数作为独立参数接收
     * （对应 CreateProcess 语义，含空格参数也能正确传递）。
     * 模板未配置返回 undefined。
     */
    static buildRemoteCommand(guestArgs: string[]): string | undefined {
        const template = ResourceManager.getInstance().getVMRemoteCommand();
        if (template === '') {
            return undefined;
        }
        const injected = guestArgs.map((arg) => VMRunner.quoteForHostShell(arg)).join(' ');
        return template.replace(/\$\{cmd\}/g, injected);
    }

    /** 宿主 shell 单引号包裹（内含单引号时按 POSIX 规则转义） */
    static quoteForHostShell(cmd: string): string {
        return `'` + cmd.replace(/'/g, `'\\''`) + `'`;
    }

    /**
     * 确保 Uv4Caller.exe 已拷贝到 <项目>/.vscode/ 下（宿主侧文件操作，
     * 项目目录经共享文件夹挂载进 VM，因此 VM 侧可见）。
     */
    static ensureUv4Caller(vscodeDir: File): File | undefined {
        const dest = new File(vscodeDir.path + File.sep + 'Uv4Caller.exe');
        const src = ResourceManager.getInstance().getBuilderExe();
        if (!new File(src).IsFile()) {
            return undefined;
        }
        if (!dest.IsFile()) {
            // 注意：不能用 File.CreateDir(true)——它对 POSIX 绝对路径分割后首段为空会 mkdirSync('') 报 ENOENT
            fs.mkdirSync(vscodeDir.path, { recursive: true });
            fs.copyFileSync(src, dest.path);
        }
        return dest;
    }

    /**
     * 推导 VM 内 Uv4Caller.exe 路径：translatePath(<项目>/.vscode) + \Uv4Caller.exe
     */
    static deriveUv4CallerVmPath(vscodeDir: File): string | undefined {
        const vmDir = VMRunner.translatePath(vscodeDir.path);
        if (vmDir === undefined) {
            return undefined;
        }
        return vmDir + '\\Uv4Caller.exe';
    }

    //=========================================================================
    // 本地头文件缓存（<项目>/.vscode/keil_headers）
    // 规避版权风险：不随插件打包分发 ARM 头文件，首次使用时从 VM 内 Keil 拉取。
    // 目录名用下划线 keil_headers
    //=========================================================================

    /** 项目本地头文件缓存根目录：<vscodeDir>/keil_headers */
    static getHeaderCacheDir(vscodeDir: File): string {
        return vscodeDir.path + File.sep + 'keil_headers';
    }

    /**
     * 确保头文件缓存存在：
     *  目录已存在 → 直接返回 true（不做验证）；
     *  不存在     → 宿主侧先创建缓存目录，再通过 RemoteCommand 模板在 VM 内执行
     *               PowerShell 脚本（Copy-Item 复制 ARMCLANG/ARMCC 头文件 + armclang 宏 dump）。
     * 任何失败（未配置 VM / VM 离线 / 超时）→ 返回 false，由调用方降级。
     */
    static ensureHeaderCache(vscodeDir: File, vmUv4Path: string): boolean {
        const cacheDir = VMRunner.getHeaderCacheDir(vscodeDir);
        // 缓存就绪判定：armclang 子目录非空才算拉取完成
        // （避免宿主预建空目录后 existsSync 误判“已缓存”而跳过拉取）
        const armClangDir = cacheDir + File.sep + 'armclang';
        if (fs.existsSync(armClangDir) && fs.readdirSync(armClangDir).length > 0) {
            return true;
        }
        if (!VMRunner.isConfigured() || vmUv4Path === '' || vmUv4Path === 'null') {
            return false;
        }

        // 1) 宿主侧先创建缓存目录（guest 经 SMB 创建目录不稳定——实测 CreateDirectory 会
        //    “假成功”（返回成功但目录不存在）；改由宿主创建目录，guest 脚本只写文件，稳定可靠）
        try {
            fs.mkdirSync(cacheDir + File.sep + 'armclang', { recursive: true });
            fs.mkdirSync(cacheDir + File.sep + 'armcc', { recursive: true });
        } catch (error) {
            return false;
        }

        // 2) 写拉取脚本到 <项目>/.vscode/（宿主侧，经共享目录 VM 可见）
        const scriptPath = vscodeDir.path + File.sep + 'fetch-keil-headers.ps1';
        try {
            fs.mkdirSync(vscodeDir.path, { recursive: true });
            fs.writeFileSync(scriptPath, VMRunner.HEADER_FETCH_SCRIPT, 'utf8');
        } catch (error) {
            return false;
        }

        // 3) 推导 VM 内路径
        const scriptVmPath = VMRunner.translatePath(scriptPath);
        const dstRootVm = VMRunner.translatePath(cacheDir);
        if (scriptVmPath === undefined || dstRootVm === undefined) {
            return false;
        }

        // 4) 由 VM 内 UV4.exe 路径反推 Keil 安装根与头文件源目录
        // 注意：vmUv4Path 是 Windows 路径（如 C:\Keil_v5\UV4\UV4.exe），macOS 的
        // path.dirname 不识别反斜杠分隔符（会把它当单个文件名返回 '.'），
        // 必须先转成正斜杠再用 posix.dirname 解析，再转回 Windows 反斜杠。
        const uv4Posix = vmUv4Path.replace(/\\/g, '/');
        const keilRootPosix = node_path.posix.dirname(node_path.posix.dirname(uv4Posix)); // C:/Keil_v5
        const keilRoot = keilRootPosix.replace(/\//g, '\\'); // C:\Keil_v5
        const armClangInc = keilRoot + '\\ARM\\ARMCLANG\\include';
        const armCcInc = keilRoot + '\\ARM\\ARMCC\\include';
        const armClangExe = keilRoot + '\\ARM\\ARMCLANG\\bin\\armclang.exe';

        // 5) 组装客户机参数数组并包装为宿主远程命令（程序 + 参数数组，CreateProcess 语义）
        const psExe = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
        const guestArgs = [psExe, '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptVmPath,
            armClangInc, armCcInc, dstRootVm, armClangExe];
        const remote = VMRunner.buildRemoteCommand(guestArgs);
        if (remote === undefined) {
            return false;
        }

        // 6) 同步执行（首次拉取需 VM 在线；180s 超时防挂死）
        try {
            child_process.execSync(remote, { stdio: 'ignore', timeout: 180000 });
        } catch (error) {
            console.error('[keil-assistant] fetch headers failed:', error.message);
            return false;
        }
        return fs.existsSync(cacheDir + File.sep + 'armclang') &&
            fs.readdirSync(cacheDir + File.sep + 'armclang').length > 0;
    }

    /**
     * VM 内执行的 PowerShell 拉取脚本：
     *  Copy-Item ARMCLANG/include/* → <dst>/armclang（目录已由宿主创建）
     *  Copy-Item ARMCC/include/*    → <dst>/armcc
     *  armclang -E -dM 空文件       → <dst 父目录>/armclang-builtin-macros.d（.vscode 根）
     *
     * 注意 1：必须用 PowerShell 原生的 Copy-Item（.NET cmdlet），不能改用 robocopy——
     * robocopy 是原生 ANSI 程序，通过 PowerShell 调用时中文路径会损坏（实测 exit 16，
     * 中文目录变乱码）；Copy-Item 正确处理 Unicode/中文/UNC 路径。
     * 注意 2：宏 dump 不能从 stdin（`-`）读取——vmrun 启动的进程 stdin 永不 EOF，
     * armclang 会一直等待输入导致挂起；必须改用临时空文件作为输入。
     * 注意 3：宏文件必须先 dump 到 VM 本地 TEMP，再 Copy-Item 到 <dst 父目录>（.vscode 根）。
     * 不能直写 keil_headers/ 目录——该目录被宿主 C/C++ 插件 IntelliSense 索引锁定，
     * 实测新建单文件会报 “being used by another process”；.vscode 根不受影响。
     * 注意 4：脚本不创建目录——guest 经 SMB 创建目录不稳定（CreateDirectory “假成功”，
     * 目录实际不存在）；目录由宿主 ensureHeaderCache 预先创建，脚本只复制文件内容。
     */
    private static readonly HEADER_FETCH_SCRIPT: string = [
        'param(',
        "    [string]$ArmClangInc,",
        "    [string]$ArmCcInc,",
        "    [string]$DstRoot,",
        "    [string]$ArmClangExe",
        ')',
        "$ErrorActionPreference = 'Continue'",
        'Copy-Item -Path "$ArmClangInc\*" -Destination (Join-Path $DstRoot "armclang") -Recurse -Force',
        'Copy-Item -Path "$ArmCcInc\*" -Destination (Join-Path $DstRoot "armcc") -Recurse -Force',
        'if (Test-Path $ArmClangExe) {',
        '    $empty = Join-Path $env:TEMP "keil-macros-empty.c"',
        '    "" | Out-File -Encoding ascii $empty',
        '    $tmp = Join-Path $env:TEMP "keil-macros.tmp"',
        '    & $ArmClangExe --target=arm-arm-none-eabi -E -dM $empty 2>&1 | Out-File -Encoding ascii $tmp',
        '    Copy-Item $tmp (Join-Path (Split-Path $DstRoot) "armclang-builtin-macros.d") -Force',
        '    Remove-Item $empty, $tmp -ErrorAction SilentlyContinue',
        '}'
    ].join('\n');
}
