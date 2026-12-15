<div align="center">

# 海上列车 · Beyond the Blue

**向着更远的地方**

[**在线乘车**](https://1772538871.github.io/beyond-the-blue-wallpaper/)　·　[**壁纸模式**](https://1772538871.github.io/beyond-the-blue-wallpaper/?wallpaper=1)　·　[**观看宣传片**](https://1772538871.github.io/beyond-the-blue-wallpaper/film.html)　·　[**直达花田**](https://1772538871.github.io/beyond-the-blue-wallpaper/?shot=field&s=716&t=9)
| **海盗船与宝藏（新）** | 灯塔岛西侧海湾停泊一艘程序化海盗帆船（木纹船体、饰带、5 门炮、锚、缆绳、帆布纹理、骷髅旗、船灯、艉窗）；栈桥上有宝箱与金币堆；自由飞行按 **Y** 或 `?shot=flight&warp=pirate` 直达 |

<sub>本仓库是 [tofeeqaroos76-coder/beyond-the-blue](https://github.com/tofeeqaroos76-coder/beyond-the-blue) 的「桌面壁纸时钟版」：在原版画面上加入时钟、四时段天色、真实太阳月亮、云层漂移与壁纸模式。</sub>

[![海上列车封面，点击观看宣传片](images/sea.jpg)](https://1772538871.github.io/beyond-the-blue-wallpaper/film.html)

</div>

---

## 这个版本新增了什么

| 功能 | 说明 |
| --- | --- |
| **时钟** | 右下角阿拉伯数字 `HH:MM`，设置里可显示/隐藏，本地记住 |
| **四个时段** | 清晨 / 白天 / 黄昏 / 夜晚，默认按真实太阳高度角自动切换；设置里也能一键选任一时段 |
| **太阳月亮会走** | 按经纬度（默认上海）+ 本地时间实时计算太阳方位与高度，影子、海面高光、天空光晕跟着走；夜晚有真实月相形状的月牙、月晕、星点、银河与月光路径 |
| **原版夕阳保留** | 黄昏沿用原来的 `sunset.png` 绘景（清掉贴图里烧死的日斑，日轮改由真实太阳高度绘制） |
| **云层漂移** | 用 Blender 把天空拆成「底图 + 云层」两张，云层独立漂移（远层约 7°/分钟、近层约 17°/分钟，双层视差）；云会遮住日轮 / 月轮并带朝光银边 |
| **夜间海面** | 深海军蓝 + 窄条碎银月光路；桥墩 / 车体去掉白天的青色反光；车窗、车灯、灯塔为暖色 |
| **过渡** | 日→昏、昏→夜按太阳高度逐像素「空间揭示」，不再两张天空图叠在一起出双影 |
| **壁纸模式** | `?wallpaper=1`：隐藏全部界面、帧率封顶 30fps |
| **设置记忆** | 画质、风力、天空、时间、时钟开关等保存在浏览器本地 |

> 画质仍是原版的 **medium** 档（1.35× 超采样、2× MSAA、1024 阴影），渲染管线与后期未变；新增的只是若干 uniform 和两次纹理采样。

## 四个时段

| 清晨 | 白天 |
| :---: | :---: |
| ![清晨](images/time-dawn.jpg) | ![白天](images/time-day.jpg) |
| **黄昏** | **夜晚** |
| ![黄昏](images/time-dusk.jpg) | ![夜晚](images/time-night.jpg) |

## 设为桌面壁纸（Lively Wallpaper）

1. 安装 [Lively Wallpaper](https://www.rocksdanister.com/lively/)（免费开源）。
2. 主界面点 **添加壁纸 → 网址**，粘贴：
   `https://1772538871.github.io/beyond-the-blue-wallpaper/?wallpaper=1`
3. 托盘右键 Lively 图标 → 设置：打开「全屏应用 / 游戏运行时暂停」，按需打开「开机启动」。
4. 想换时段、隐藏时钟，用网址参数（壁纸模式下界面是隐藏的）：

| 参数 | 说明 |
| --- | --- |
| `wallpaper=1` | 壁纸模式（隐藏界面 + 30fps 上限） |
| （不写） | 默认跟随真实时间走四个时段 |
| `period=dawn` / `day` / `dusk` / `night` | 固定某个时段 |
| `clock=0` / `clock=1` | 隐藏 / 显示右下角时钟 |
| `time=cycle` | 加速循环（10 分钟走完一天） |
| `time=manual&hour=18.5` | 手动时刻（24 小时制小数） |
| `lat=` / `lon=` | 经纬度，默认上海 31.23 / 121.47 |
| `auto=0` | 关闭自动运镜（停在当前机位） |

## 图集

| 码头白天 | 码头落日 |
| :---: | :---: |
| ![码头白天](images/pier-day.webp) | ![码头落日](images/pier-sunset.webp) |
| **午后车厢** | **风中的花田** |
| ![午后车厢](images/coach.jpg) | ![风中花田](images/bloom.jpg) |
| **海边小站** | **浅海游鱼** |
| ![海边小站](images/nagisa.jpg) | ![浅海游鱼](images/fish.jpg) |
| **风铃** | **盛夏草甸** |
| ![风铃](images/chime.jpg) | ![盛夏草甸](images/meadow.jpg) |
| **山坡俯瞰** | **水面视角** |
| ![山坡俯瞰](images/panorama.jpg) | ![水面视角](images/waterline.webp) |

![码头](images/pier.jpg)

## 旅行指南

| 想做什么 | 怎么操作 |
| --- | --- |
| 随车旅行 | 打开自动运镜，或用 `[` 和 `]` 在 13 个机位间切换 |
| 暂停、调速 | 空格暂停或继续，底部可选 0.5×、1×、1.5×、2× |
| 自由飞行 | **F** 进入或返回，拖动环顾，**WASD** 移动，**Q / E** 降低或升高，**Shift** 加速 |
| 换个地方 | 飞行时使用目的地栏，18 个落点中有 **1** 浪尖、**4** 灯塔、**5** 帆港、**N** 草甸 |
| 等一场落日 | **T** 切换白天与黄昏，**C** 切换绘景天空与程序积云 |
| 选时段 | 设置 →「时间」：跟随真实时间 / 加速循环 / 清晨 / 白天 / 黄昏 / 夜晚 / 自定义时刻 |
| 留下照片 | **H** 隐藏或恢复界面，**P** 保存当前画面 |
| 听自己的歌 | 打开旅行设置，选择本地音频。文件在设备上播放，无需上传 |

手机上可以使用屏幕上的按钮、摇杆和升降键。建议横屏游览。集成显卡或较旧的设备可以在右上角设置里选择「流畅」。

## 第一次来，试试这三段旅程

**坐在靠窗的位置。** 选「窗外的夏天」或「午后车厢」，打开右上角的声音。到了海上，按 **T** 看落日的颜色从车窗漫进来。

[![午后车厢](images/coach.jpg)](https://1772538871.github.io/beyond-the-blue-wallpaper/?shot=salon&dusk=1)

**在花田等一班车。** 选「风中的花田」，看车尾掠过时铁轨边的草叶先伏下、再弹起。打开旅行设置调高风力，海浪、草坡和帘子都会跟着变。

[![电车从雏菊与麦穗上方驶过](images/bloom.jpg)](https://1772538871.github.io/beyond-the-blue-wallpaper/?shot=field&s=716&t=9)

**下车，走到海边。** 按 **F** 自由飞行，再按 **8** 去小站，按 **V** 看风铃，或按 **M** 去码头找水下的鱼群。按 **H** 收起界面，遇到喜欢的画面就按 **P** 拍下来。

## 这片海是怎样动起来的

![贴近水面看列车驶过长桥，浪尖映着蓝天和桥墩，远处是灯塔](images/waterline.webp)

- **海面** 由不同尺度的波浪叠加。浅滩的礁石、桥墩旁的白沫和天空倒影会随视角变化；夜晚变成深海军蓝，月光在浪面上碎成一条细路。
- **天空** 是绘景贴图 + 解析光晕：白天 `august-base.png` + 独立云层 `august-clouds.png`，黄昏 `sunset.png`；云层独立漂移并会遮住太阳 / 月亮。
- **风** 同时吹过海和陆地。近处能看到单片草叶，远处由简化的草簇和花色接上，沿山坡逐渐淡出。  
- **镜头** 可以跟随列车、进入车厢、环绕车身，也可以离开轨道。在自由飞行里暂停列车，仍然能移动相机。

## 在本地运行

网页使用原生 JavaScript 和 [Three.js](src/THREE-LICENSE.txt)，无需安装前端依赖或配置密钥。

**Windows 一键预览**：双击 `本地打开.cmd`（需要 Node.js），它会启动本地静态服务器并自动打开浏览器；地址是 http://127.0.0.1:8000/ ，关掉黑色窗口即停止。

也可以用其它静态服务器：

```sh
python -m http.server 8000 --bind 127.0.0.1
```

然后浏览器打开 http://127.0.0.1:8000/ 。场景代码在 `src/`，天空与海面数据在 `artwork/`。

## 素材与来源

- 原版项目：[tofeeqaroos76-coder/beyond-the-blue](https://github.com/tofeeqaroos76-coder/beyond-the-blue)（本仓库保留原版画面与素材，署名不变）。
- 本仓库新增的「天空底图 / 云层」由 Blender 脚本 `tools/split_clouds.py` 从原版 `artwork/august.png` 拆分得到。
- 宣传片《向着更远的地方》使用原项目的早期实机镜头剪辑，配乐为ヨルシカ《老人と海》。网页中的风浪声与轮轨声由浏览器实时合成。
- Three.js 许可：`src/THREE-LICENSE.txt`。