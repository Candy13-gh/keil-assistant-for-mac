# Keil Assistant for Mac

> 本插件 fork 自 [github0null/keil-assistant](https://github.com/github0null/keil-assistant)（原插件作者：**github0null**）。
> 在原版基础上做了 **macOS + 虚拟机（VM）转发** 适配：编译/下载等命令转发到 Windows 虚拟机中的 Keil 执行，其余逻辑与原版保持一致。

## 原版插件已不再更新，如有需要，请下载源码自行编译后使用

> 以下链接指向**原版插件**（原作者发布）：
> [Marketplace: CL.keil-assistant](https://marketplace.visualstudio.com/items?itemName=CL.keil-assistant)

## [English](./README_EN.md)

## 简述 📑

vscode 上的 Keil 辅助工具，与 c/c++ 插件配合使用.

能够为 Keil 项目提供 语法高亮、代码片段 的功能，并支持对 keil 项目进行 编译、下载。

**仅支持 Keil uVison 5 及以上版本**  

**原版仅支持 Windows 平台；本 fork 支持 macOS，通过虚拟机转发在 Windows 虚拟机内执行 Keil 命令行**

![preview](./res/preview/preview.png)

***

## 功能特性🎉

- 加载 Keil C51/ARM 项目，并以 Keil 项目资源管理器的展示方式显示项目视图
- 自动监视 keil 项目文件的变化，及时更新项目视图
- 通过调用 Keil 命令行接口实现 编译，重新编译，烧录 keil 项目
- 自动生成 c_cpp_properties.json 文件，使 C/C++ 插件的语法分析能正常进行

***

## 用法 📖

### 准备工作

1. 安装 C/C++ 插件
>
2. 进入 Keil-Assistant 插件设置，设置好 keil 可执行文件 UV4.exe 的绝对路径
 
 ![setting](./res/preview/setting.png)

***

### 开始使用 🏃‍♀️

1. 在 Keil 上创建好项目，添加好文件，头文件路径等
> 
2. 点击 **打开项目** 图标 或者 **使用 vscode 直接打开 keil 项目文件(.uvproj) 所在的目录**，插件会自动加载 keil 项目；
 
 ![load](./res/preview/load.png)

### 常用操作

- **编译，烧录**：提供了 3 个按钮，分别代表 编译，下载，重新编译
 
 ![build](./res/preview/build.png)

>

- **保存和刷新**：在 Keil 上添加/删除源文件，更改，配置项目，更改完毕后点击 **保存所有**，插件检测到 keil 项目变化后会自动刷新项目
 
 ![keil_save_all](./res/preview/keil_save_all.png)

>

- **打开源文件**：单击源文件将以预览模式打开，双击源文件将切换到非预览模式打开
 
 ![open_file](./res/preview/open_file.png)

>

- **切换 c/c++ 插件的配置**：点击目标名称在多个 c/c++ 配置中切换
 
 ![cpp_config](./res/preview/cpp_config.png)

>

- **切换 keil Target**：点击项目的切换按钮，可以在多个 Keil Target 之间切换
 
 ![active_target](./res/preview/active_target.png)

>

- **展开引用**：在编译完成后，可以点击源文件项的箭头图标展开其引用（仅支持 ARM 项目）
 
 ![show_referance](./res/preview/ref_show.png)

***

### 其他设置

- 工作区设置：项目排除列表(`KeilAssistant.Project.ExcludeList`)
 当某个目录下存在多个 keil 项目时，使用插件打开该目录，插件会加载所有的 keil 项目，通过此选项，可以指定需要排除哪些 keil 项目，防止在打开该工作区时自动加载该项目
 **默认的排除列表**：
  ```json
  [
      "template.uvproj",
      "template.uvprojx"
  ]
  ```

***

### macOS / 虚拟机模式（VM 模式）🍎

原版仅在 Windows 上运行（直接调用本机 `UV4.exe`）。本 fork 在 macOS 上运行 Keil：插件把编译/下载等命令转发到虚拟机内执行，其余逻辑不变。

**原理**：本插件只负责两件事：

1. **调用转发命令**：按 `KeilAssistant.VM.RemoteCommand` 模板，在虚拟机内执行 Keil 命令行（编译/下载等）
2. **路径替换**：把宿主路径替换成虚拟机内路径（`VM.HostPath` → `VM.VmPath`）

**虚拟机的选择与文件映射方式由你自行决定**：本项目仅在 **VMware Fusion + SMB 网络共享** 方案下验证可行。如果你使用其他虚拟机或映射方式（HGFS、共享文件夹、NFS 等），请自行研究适配——插件只负责命令转发与路径替换，不关心底层如何联通。

**本方案（VMware Fusion + SMB）的前提准备**：
- VMware Fusion 中安装好 Windows 虚拟机，并在其中装好 Keil MDK
- 在虚拟机内挂载宿主的共享目录（如网络位置 `\\<hostIP>\<share>`），确保虚拟机内能访问到工程目录
- 虚拟机内启用 **.NET Framework 3.5**（Uv4Caller.exe 依赖）

**设置项**（3 个，`设置 → 搜索 KeilAssistant.VM`）：

| 设置项 | 说明 | 示例 |
|---|---|---|
| `KeilAssistant.VM.RemoteCommand` | 虚拟机执行命令模板，`${cmd}` 会被替换为客户机程序路径+参数；**非空 = 开启 VM 模式**；**必须包含 `-interactive`**（否则虚拟机内进程无法访问宿主 SMB 共享） | `vmrun -T fusion -gu <guestUser> -gp <guestPass> -vp <vmEncryptionPass> runProgramInGuest "/path/to/win.vmx" -interactive ${cmd}` |
| `KeilAssistant.VM.HostPath` | 宿主上被共享的目录（前缀匹配，用于路径映射） | `/Users/yourName` |
| `KeilAssistant.VM.VmPath` | 该目录在虚拟机内的对应路径（原样替换，不解析） | `\\192.168.x.x\share` 或 `Z:` |

> `-vp` 为虚拟机加密密码（若启用了加密）；`-gp` 为客户机 Windows 登录密码（空密码可能被 vmrun 拒绝）。

**Uv4Caller.exe**：Keil 命令行包装器（依赖 .NET 3.5）。开启 VM 模式后，首次构建时插件会自动把它拷贝到 `<工程>/.vscode/` 并在虚拟机内调用，无需手动配置。

**头文件缓存**：由于 UV4/armclang 在虚拟机内，宿主 C/C++ 插件无法直接读取其安装目录。首次加载工程时，插件会通过 `vmrun` 把虚拟机内 Keil 的 ARMCLANG/ARMCC 头文件（及 armclang 内置宏）自动拉取到 `<工程>/.vscode/keil_headers/`，作为 IntelliSense 头文件路径（`c_cpp_properties.json` 自动生成）。

**其他设置**：`KeilAssistant.MDK.Uv4Path` / `KeilAssistant.C51.Uv4Path` 填虚拟机**内**的 UV4.exe 绝对路径（如 `C:\Keil_v5\UV4\UV4.exe`）。

### 还有其他问题 ？

自己想办法问AI解决一下

以下为**原插件作者**的交流渠道：

- [论坛（原作者）: https://discuss.em-ide.com/t/keil-assistant](https://discuss.em-ide.com/t/keil-assistant)

- [Github Issue（原作者）: https://github.com/github0null/keil-assistant/issues](https://github.com/github0null/keil-assistant/issues)
