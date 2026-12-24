# NeriPlayer Website

[NeriPlayer](https://github.com/cwuom/NeriPlayer) 和 [NeriPlayer Desktop](https://github.com/cwuom/NeriPlayer-Desktop) 的官网，地址是 [neri.kano.kim](https://neri.kano.kim)。静态页面，没有运行时依赖。

## 本地预览

```sh
node tools/build.mjs --watch   # 由 src/ 生成 index.html 和 en/index.html，改动后自动重新生成
node tools/serve.mjs 6060      # 打开 http://localhost:6060，保存后自动刷新
```

## 改哪里

| 想改什么 | 文件 |
| --- | --- |
| 中英文文案、页面结构 | `src/page.mjs`，两种语言写在同一处：`t('中文', 'English')` |
| 演示曲《星轨》的逐字时间 | `src/song.mjs` |
| 样式 | `assets/css/main.css` |
| 交互 | `assets/js/main.js` |
| 音效面板的预设、曲线和试听 | `assets/js/dsp.mjs`，预设数值照抄安卓端的 `AudioEffectsPresets.kt`，应用改了这里也要改 |
| 卡拉 OK 声波和 USB 采样点的图形 | `src/shapes.mjs`，由 `tools/build-shapes.py` 从演示曲生成，人声那条是按歌词时间画的示意 |

滚动特效写在 `main.css` 末尾：一幕是一个 `.track`，高度决定滚多久，里面的 `.pin` 停在屏幕上。动画只用位移、缩放、旋转和透明度，绑在滚动进度上（`animation-timeline`）。浏览器不支持、系统开了「减少动态效果」或者窗口太矮时，直接显示最终画面，所以新加的内容先写好静止时的样子，再加动画。脚本只管需要换内容的几幕（`data-scene`）。

`index.html` 和 `en/index.html` 是生成出来的，不要直接改。版本号、下载地址和下载量来自 `assets/data/github.json`，部署时由 `tools/build-github-snapshot.mjs` 更新，只认 `NeriPlayer-*` 的正式版。

页面上的「尝鲜版」标记，表示功能已经合并、还没进安卓正式版：正式版的发布时间早于 `src/page.mjs` 里的 `WRITTEN` 才显示，写了新功能就把这个时间改到合并之后。iOS 按钮在发布页附带 `iOS-preview` 安装包后会自动变成直接下载。

改过标题文字后，标题字体要重新取字（需要 `fonttools`、`brotli` 和 MiSans Bold）：

```sh
python tools/build-font.py <MiSans-Bold.woff2>   # 加 --check 只检查有没有缺字
```

## 更新截图

截图都来自真实界面，歌曲和封面是演示用的。

1. 桌面端：`tools/capture/desktop.mjs`，准备步骤写在文件开头。音效、情绪、统计和一起听的局部图（`crop-*`）是旧版界面里裁的，要重拍得先给它补上这几页。
2. 安卓端：在模拟器里导入演示歌曲，存成 `phone/<页面>-<zh|en>.png`（1344x2992，跟着网站深浅色换的页面在后面加 `-light`、`-dark`）和 `tablet/np-<zh|en>.png`（2560x1600）。导入完成页要真的搜歌才会出现，拍完用 `python tools/capture/import-deck.py <截图>` 把专辑封面换成演示封面。
3. 裁切和压缩：`python tools/capture/crop.py <截图目录>`，再 `python tools/build-shots.py <截图目录>`。
4. 模组和 iPhone：`python tools/capture/mod-phones.py <NeriPlayer 源码目录>`、`python tools/capture/ios-devices.py <NeriPlayer 源码目录>`。自带模组的名字、颜色和图标在 `src/mods.mjs`。
5. 分享图：预览服务开着时运行 `node tools/make-images.mjs`。
6. 应用图标：`python tools/build-icons.py <NeriPlayer 源码目录>`。

## 测试

```sh
node --test "tools/tests/*.test.mjs"
```
