# 特别感谢《风之谱》的原创作者！

[访问原创作者的哔哩哔哩主页](https://space.bilibili.com/8769987?spm_id_from=333.788.upinfo.detail.click)

# 风之谱 · Ocarina Link

让 Switch 2 上的《塞尔达传说 时之笛》根据曲谱自动按键演奏。网页可以试听陶笛音色、载入曲库歌曲，也可以导入 MIDI 或文本乐谱。

| 用法 | 入口 | 需要什么 |
| --- | --- | --- |
| 只试听 | [风之谱-双击打开.html](风之谱-双击打开.html) | 电脑浏览器 |
| 普通 ESP32 无线版 | [风之谱-双击打开.html](风之谱-双击打开.html) | 支持经典蓝牙的普通 ESP32、USB 数据线、电脑版 Chrome 或 Edge |
| Windows 键盘手柄版 | [launch-wsl-controller.cmd](开发者源码/风之谱/scripts/launch-wsl-controller.cmd) | Windows 11、WSL 2、Node.js 和能透传给 WSL 的蓝牙适配器，已在内置 RZ616 上验证 |

从 GitHub 仓库下载 ZIP 后，请完整解压再打开相应入口。

## 普通 ESP32 无线版

1. 用 USB 数据线把普通 ESP32 接到电脑。用 Chrome 或 Edge 打开 [风之谱-双击打开.html](风之谱-双击打开.html)。
2. 展开「安装与连接」，点「选择串口并烧录」，选择开发板的串口。烧录会覆盖板上的原固件。
3. 保持开发板接在电脑上。烧录完成后点「连接 ESP32 串口」，等待「串口就绪」。
4. 在 Switch 2 打开「手柄 → 更改握法／顺序」。回到网页发送 **L＋R**，让 ESP32 成为 1P，再发送 **A** 确认。
5. 回到游戏，取出陶笛并试吹一个音。选好曲谱，勾选已经确认手柄和演奏画面，再点「发到 Switch 2」。

普通 ESP32 支持经典蓝牙，示例为 ESP32-WROOM-32。串口选择、进入烧录模式和常见故障见 [从零上手教程](从零上手教程.txt)。

## Windows 键盘手柄版

### 已配置好 WSL 的电脑

1. 双击 [launch-wsl-controller.cmd](开发者源码/风之谱/scripts/launch-wsl-controller.cmd)。它会用默认浏览器打开 [键盘手柄页面](http://127.0.0.1:8787/#keyboardController)。再次双击会新开一个标签页。
2. 等待网页显示「手柄可被发现」，在 Switch 2 打开「手柄 → 更改握法／顺序」。看到网页显示「手柄已连接」后，点「启用键盘」。
3. 同时按住 **Q＋E** 发送 **L＋R**，松开后按 **小键盘 6** 发送 **A** 确认。
4. 进入陶笛演奏画面，点「试吹一个音」。从「练习曲」选歌，或在曲库里用「导入 MIDI／文本」载入自己的谱。勾选已确认模拟手柄是 1P，再点「发到 Switch 2」。

「断开手柄」会停止自动重连，点「开启手柄连接」可重新开始配对。切换窗口或进入网页输入框时，键盘控制会松开按键。需要停止自动演奏时，点「■」。

| 键盘 | Switch 手柄 |
| --- | --- |
| WASD／方向键 | 左摇杆／右摇杆 |
| 小键盘 6／2／8／4 | A／B／X／Y |
| T／F／G／H | 十字键上／左／下／右 |
| Q／E | L／R |
| 主键区 1／3 | ZL／ZR |
| P／M | ＋／－ |
| Home | Switch 主机菜单 |
| R／V | 按下左／右摇杆 |
| C | 短按截图，长按录像 |

在支持录像的游戏里，点「每 28 秒录像」会每隔 28 秒长按一次截图键，由 Switch 2 将之前最多 30 秒的画面保存到主机相册。再点「停止定时录像」可关闭。 [任天堂录像说明](https://en-americas-support.nintendo.com/app/answers/detail/a_id/68293/)

### 在新电脑上配置 WSL

以下是已验证的 **Windows 11 x64＋Ubuntu 24.04＋内置 MediaTek RZ616（USB ID `0489:E0D8`）** 组合。启动脚本使用名为 `Ubuntu-24.04` 的 WSL 2 发行版。当前自动透传按这个蓝牙硬件 ID 查找设备。

1. 安装 [Node.js](https://nodejs.org/en/download) 和 [usbipd-win](https://github.com/dorssel/usbipd-win/releases)，确保运行 `node --version` 可用。这里用 Node.js 24。若还没有 Ubuntu，在管理员 PowerShell 中运行以下命令，并按 Windows 提示完成安装。

   ```powershell
   wsl --install -d Ubuntu-24.04
   wsl --list --verbose
   ```

2. 在管理员 PowerShell 运行 `usbipd list`，找到 `0489:E0D8` 所在行。将下面的 `6-1` 换成实际的 BUSID，只绑定一次。

   ```powershell
   usbipd bind --busid 6-1
   ```

   USB 透传的安装和命令见 [Microsoft WSL USB 文档](https://learn.microsoft.com/en-us/windows/wsl/connect-usb)。

3. 确认 WSL 内核启用了 `CONFIG_BT_HCIBTUSB_MTK`。在这台 RZ616 测试机上，标准 WSL 内核缺少这项驱动，蓝牙初始化会超时。可使用已验证的 [intercreate 社区内核 6.18.35.2-ic](https://github.com/intercreate/WSL2-Linux-Kernel/releases/tag/linux-msft-wsl-6.18.35.2-ic) 中的内核和模块 VHDX。

   将两个文件存放在 Windows 上，例如 `D:\WSL\kernel`。把以下选项合并到用户目录的 `.wslconfig`，路径改成实际位置。运行 `wsl --shutdown` 后再打开 Ubuntu。这个配置会作用于该用户的所有 WSL 2 发行版。 [Microsoft WSL 自定义内核配置](https://learn.microsoft.com/en-us/windows/wsl/wsl-config)

   ```ini
   [wsl2]
   kernel=D:\\WSL\\kernel\\linux-msft-wsl-6.18.35.2-ic-kernel
   kernelModules=D:\\WSL\\kernel\\linux-msft-wsl-6.18.35.2-ic-kernel-modules.vhdx
   ```

4. 用 Ubuntu 终端进入本仓库根目录，安装依赖、下载 RZ616 固件，并构建蓝牙后端。以下命令适用于首次配置。

   ```bash
   sudo apt-get update
   sudo apt-get install -y bluez build-essential ca-certificates curl git meson ninja-build \
     pkg-config libglib2.0-dev libjson-glib-dev libbluetooth-dev libssl-dev

   sudo install -d /opt/switch-controller/firmware/mediatek
   sudo curl -fL \
     https://gitlab.com/kernel-firmware/linux-firmware/-/raw/main/mediatek/BT_RAM_CODE_MT7922_1_1_hdr.bin \
     -o /opt/switch-controller/firmware/mediatek/BT_RAM_CODE_MT7922_1_1_hdr.bin

   backend=/opt/switch-controller/pcble2gamepad
   sudo git clone https://github.com/wozt/pcble2gamepad.git "$backend"
   sudo git -C "$backend" checkout --detach adb16415a03e4ab9de60c8fb49382b1b059a706a
   sudo git -C "$backend" apply "$PWD/开发者源码/风之谱/scripts/pcble2gamepad-reconnect.patch"
   sudo meson setup "$backend/build" "$backend" -Dgui=disabled
   sudo meson compile -C "$backend/build" pcble2gamepad-controller-backend
   ```

   模拟手柄使用 [pcble2gamepad](https://github.com/wozt/pcble2gamepad)。包内补丁缩短了经典蓝牙重连的等待时间，避免重连卡住时手柄进程超时退出。

5. 回到 Windows，双击启动脚本。它会让 WSL 接管蓝牙 USB 功能，并启动本机网页。在 WSL 使用这块蓝牙适配器期间，Windows 无法同时使用它。

### 查找故障

- 浏览器没有自动打开时，可直接访问 [本机控制页](http://127.0.0.1:8787/#keyboardController)。如果网页也打不开，先检查启动窗口里的报错以及 `node --version`。
- Switch 2 找不到模拟手柄时，在网页先断开再开启手柄连接。等网页显示「手柄可被发现」，重新进入主机的「更改握法／顺序」。
- 网页显示「WSL 未响应」或「手柄启动失败」时，查看启动窗口，并用 `wsl --list --verbose`、`usbipd list` 检查 Ubuntu 和蓝牙设备状态。
- 想把蓝牙还给 Windows，先关闭风之谱启动窗口，再运行 `usbipd detach --busid 6-1`，将示例 BUSID 换成实际值。

## 文件与许可

- [网页源文件](开发者源码/风之谱/web/index.html) 和 [练习曲谱](开发者源码/风之谱/web/practice-songs.js) 位于 `开发者源码/风之谱/web`。Windows 版启动时把页面、脚本和曲库组装后在本机提供。GitHub 页面可用于查看源码和下载文件。
- [重建说明](开发者源码/重建说明.txt) 记录了普通 ESP32 无线固件的构建环境。原社区包随附的校验清单记录了该发布包的文件版本。
- 网页原创部分见 [MIT 许可](许可与鸣谢/风之谱-MIT.txt)。SwitchKBM、BTstack、曲库来源和其他第三方组件适用各自的声明，见 [许可与鸣谢](许可与鸣谢) 和 [网页第三方说明](开发者源码/风之谱/THIRD_PARTY.md)。
