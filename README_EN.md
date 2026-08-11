# Keil Assistant for Mac

> This is a fork of [github0null/keil-assistant](https://github.com/github0null/keil-assistant) (original author: **github0null**), adapted for **macOS + Virtual Machine (VM) forwarding**: build/download commands are forwarded to a Windows VM running Keil; everything else stays the same as the original.

> The link below points to the **original plugin** (published by the original author):
> [Marketplace: CL.keil-assistant](https://marketplace.visualstudio.com/items?itemName=CL.keil-assistant)

## Summary 📑

Keil assistive tool on VScode, used with C/C++ plug-in.

It provides syntax highlighting, code snippets for Keil projects, and supports compiling and downloading Keil projects.

**Keil uVison 5 and above is supported only**  

**Original: Windows only. This fork: macOS, forwarding the Keil command line into a Windows VM**

![preview](./res/preview/preview.png)

***

## Features 🎉

- Load the Keil C51/ARM project and display the project view as the Keil project style
- Automatically monitor keil project files for changes and keep project views up to date
- Compile, recompile, and burn Keil projects by calling the Keil command-line interface
- Automatically generate c_cpp_property.json for C/C++ plug-in

***

## Usage 📖

### Preparatory work

1. Install the C/C++ plug-in
>
2. Go to the Keil-Assistant plug-in Settings and set the absolute path of the Keil executable uv4.exe
 
 ![setting](./res/preview/setting.png)

***

### Start 🏃‍♀️

1. Create a project on Keil, add files, header path, etc
> 
2. Click **Open the Project** icon or **Use Vscode to directly open the directory where keil project file (.uvproj) is located**, and the keil project will be automatically loaded by the plug-in;
 
 ![load](./res/preview/load.png)

### Common operations

- **Compile and burn**：Three buttons are provided, one for compile, one for download, and one for recompile
 
 ![build](./res/preview/build.png)

>

- **Save and refresh**：Add/delete the source file, change and configure the project on Keil. Click **Save all** when the change is finished. The plug-in will automatically refresh the project when it detects the change of the Keil project
 
 ![keil_save_all](./res/preview/keil_save_all.png)

>

- **Open source file**：Clicking the source file will open it in preview mode, and double-clicking the source file will switch it to non-preview mode
 
 ![open_file](./res/preview/open_file.png)

>

- **Toggle the C/C++ plug-in configuration**：Click the target name to toggle between multiple C/C++ configurations
 
 ![cpp_config](./res/preview/cpp_config.png)

>

- **Switch keil Target**：Click the project toggle button to toggle between multiple Keil targets
 
 ![active_target](./res/preview/active_target.png)

>

- **Show reference**：After compilation is complete, you can expand the reference by clicking on the arrow icon for the source item (ARM project only)
 
 ![show_referance](./res/preview/ref_show.png)

***

### Other settings

- Workspace Settings: Project exclusion list(`KeilAssistant.Project.ExcludeList`)
 When there are multiple Keil projects in a directory, open it with the plug-in, and the plug-in loads all keil projects. This option allows you to specify which Keil projects you want to exclude, preventing the project from being automatically loaded when the workspace is opened
 **The default exclusion list**：
  ```json
  [
      "template.uvproj",
      "template.uvprojx"
  ]
  ```

***

### macOS / Virtual Machine mode (VM mode) 🍎

The original plugin runs on Windows only (calling the local `UV4.exe` directly). This fork runs Keil on macOS: the plugin forwards build/download commands into a VM and executes them there; everything else stays the same.

**How it works** — this plugin only does two things:

1. **Forward the command**: execute the Keil command line inside the VM using the `KeilAssistant.VM.RemoteCommand` template
2. **Translate paths**: replace host paths with in-VM paths (`VM.HostPath` → `VM.VmPath`)

**The choice of VM and how files are shared is up to you**: this project has only been verified with **VMware Fusion + SMB network share**. If you use other VMs or sharing methods (HGFS, shared folders, NFS, etc.), please figure them out on your own — the plugin only handles command forwarding and path translation, and does not care how the underlying connectivity is established.

**Prerequisites (this verified setup: VMware Fusion + SMB)**:
- A Windows VM in VMware Fusion with Keil MDK (and C51) installed
- Mount the host's shared directory inside the VM (e.g. network location `\\<hostIP>\<share>`) so the VM can reach your project directory
- Enable **.NET Framework 3.5** in the VM (required by Uv4Caller.exe)

**Settings** (3 items, `Settings → search KeilAssistant.VM`):

| Setting | Description | Example |
|---|---|---|
| `KeilAssistant.VM.RemoteCommand` | VM command template; `${cmd}` is replaced by the guest program path + its args; **non-empty = VM mode ON**; **must include `-interactive`** (otherwise the in-guest process cannot access the host SMB share) | `vmrun -T fusion -gu <guestUser> -gp <guestPass> -vp <vmEncryptionPass> runProgramInGuest "/path/to/win.vmx" -interactive ${cmd}` |
| `KeilAssistant.VM.HostPath` | The shared directory on the host (prefix-matched for path mapping) | `/Users/yourName` |
| `KeilAssistant.VM.VmPath` | The corresponding path of `HostPath` inside the VM (replaced as-is, not interpreted) | `\\192.168.x.x\share` or `Z:` |

> `-vp` is the VM encryption password (if encryption is enabled); `-gp` is the Windows login password (empty passwords may be rejected by vmrun).

**Uv4Caller.exe**: a Keil command-line wrapper (requires .NET 3.5). Once VM mode is on, the plugin copies it to `<project>/.vscode/` on first build and invokes it inside the VM — no manual setup needed.

**Header cache**: since UV4/armclang live inside the VM, the host C/C++ extension cannot read their install directories. On the first load, the plugin fetches the ARMCLANG/ARMCC headers (and armclang built-in macros) from the VM into `<project>/.vscode/keil_headers/` via `vmrun`, and uses them as the IntelliSense include path (`c_cpp_properties.json` is generated automatically).

**Other settings**: `KeilAssistant.MDK.Uv4Path` / `KeilAssistant.C51.Uv4Path` should be the absolute path of UV4.exe **inside the VM** (e.g. `C:\Keil_v5\UV4\UV4.exe`).

### Any other questions ?

Figure it out with AI on your own.

The links below belong to the **original plugin author**:

- [Discussion (original author): https://discuss.em-ide.com/t/keil-assistant](https://discuss.em-ide.com/t/keil-assistant)

- [Github Issue (original author): https://github.com/github0null/keil-assistant/issues](https://github.com/github0null/keil-assistant/issues)