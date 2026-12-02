# 第三方组件

- 华语曲目索引引用 Ziyu Wang 等人的 **POP909: A Pop-song Dataset for Music Arrangement Generation**，ISMIR 2020。页面包含 909 首曲目的元数据，选中后读取原仓库的 MIDI。POP909 按 MIT 发布，许可副本见 licenses/POP909-MIT.txt。 [论文与数据](https://github.com/music-x-lab/POP909-Dataset)
- 在线搜索可直接访问 BitMidi 和 Wikimedia Commons 的公开接口。各曲目保留原始来源链接。

- `switch_ESP32.{cpp,h}`：Copyright (c) 2023 esp32beans@gmail.com，MIT，许可证保留在文件顶部。这两个文件来自 [Switch 2 桥接项目的固定提交](https://github.com/chococobyeol/esp32s3-switch2-keyboard-bridge/tree/bdfc83104a9e2cdf0ce90a439d63c470757228b3/firmware/esp32s3_switch2_keyboard)。
- 固件通过 [Arduino ESP32 3.3.10](https://github.com/espressif/arduino-esp32/tree/3.3.10) 构建，核心适用 LGPL 2.1。预编译工具与库的版本、下载地址及校验见 [板卡索引](https://espressif.github.io/arduino-esp32/package_esp32_index.json) 的 3.3.10 条目。源码与构建步骤见 docs/FLASH.md；可重建并更换核心。
- ESP-IDF（含 TinyUSB、mbedTLS 等）适用各 [上游源码与组件公告](https://github.com/espressif/esp-idf)。项目不内含任天堂资产或 ROM。
- 未复制 Mutopia 作品。用户主动进行在线搜索或导入时从 [Mutopia](https://www.mutopiaproject.org/legal.html) 获取；每首作品的许可在原页面列出。
- 曲目索引包含来自 [BitMidi](https://bitmidi.com/about)、[Zelda Dungeon](https://www.zeldadungeon.net/wiki/Ocarina_of_Time_Midis) 和 [Online Sequencer](https://onlinesequencer.net/) 的公开曲谱。带离线曲库的 HTML 内嵌从这些来源提取的单声部音符和时值。曲目旁保留来源链接。Tetris A 型所用的《货郎之歌》是传统曲调，本项目按传统旋律制作单声部版本。 [Tetris 官方资料](https://tetris.com/news/fun-facts)
- 发布版控制台的浏览器烧录功能捆绑 [esptool-js 0.7.1](https://github.com/espressif/esptool-js/tree/v0.7.1)，来自 npm 的发行 bundle。用 Apache-2.0 许可，副本见 licenses；bundle 保留其第三方代码与声明。
- Windows 便携包内含 [Node.js 24.13.0 Windows x64](https://nodejs.org/dist/v24.13.0/) 的官方可执行文件及其许可证，未修改 Node.js。
