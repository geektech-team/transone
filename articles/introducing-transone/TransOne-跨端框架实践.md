# 我用 Codex 写了个能把 TypeScript 编译到八个端的前端框架

同一个「+1」按钮，放进微信小程序，模板上写的是 `bindtap`。放进支付宝小程序，这个位置就要写成 `onTap`。要是按钮管的是购物车，过几天产品又把每次加一件改成每次加两件，最容易漏的恰好是某个平时很少打开的端。

我用 Codex 写了一个跨端前端框架，叫 TransOne。我想把「点一次加几件」留在 TypeScript 里，把「这个平台怎么接住一次点击」交给编译器。为了看它到底做到了哪一步，我拿同一个脚手架项目，分别构建了 Web、微信、支付宝、抖音、小红书，以及 iOS、Android、鸿蒙八种产物。下面就顺着这一个按钮，打开生成的文件看看。

## 点一下按钮之后

示例首页只引用一张叫 `CardComponent` 的卡片。卡片的初始计数是 0，`increment()` 方法只有一句 `this.state.count += 1`。视图里和计数有关的代码只有两行，第一行显示当前值，第二行把点击交给这个方法。

```ts
h('p', {}, ['Count: {{count}}']),
h('button', {}, ['+1'], { click: () => this.increment() }),
```

构建到 Web，浏览器加载 HTML 和 JavaScript。我在页面上点了一次，数字从 0 变成 1。打开微信的构建目录，卡片已经拆成模板、样式、组件配置和 JS 四个文件。在 WXML 里顺着 `bindtap="increment"` 找过去，同名的 JS 方法调用了 `this.setData`，把新值写回 `count`。如果以后按钮点了没反应，我知道该先看哪个文件。

![同一张计数卡片生成的微信 WXML、支付宝 AXML 和 iOS SwiftUI 代码](images/button-outputs.png)

再翻两个目录，抖音的模板后缀是 `.ttml`，小红书的是 `.xhsml`。同样是一个按钮，四种小程序有四套文件格式。

TransOne 在小程序编译器里共用一段分析逻辑。它从 TypeScript 的语法树里找到按钮节点、文本绑定和点击方法，写文件时才套用各端的事件名、模板后缀和样式规则。修复一次点击方法的解析，四个小程序都能用到。

换到 iOS，打开的是 `ContentView.swift`。数字存在 SwiftUI 的 `@State` 变量里，加法直接写进了 `Button` 的动作。Android 工程里能找到 Compose 的 `Button(onClick = …)`，鸿蒙工程里对应的是 ArkUI 的 `.onClick(…)`。那两行 TypeScript 最后长什么样，由目标平台决定。Codex 参与的是框架开发，读者自己运行这些构建命令，只需要本地的编译器。

## 只改一个数字会怎样

我把卡片基类里的 `+= 1` 改成 `+= 2`，保留所有视图，再让 Codex 重新构建八个端。这是我更在意的检验。实际做需求时，成本往往出在第二次改动上。第一次把按钮做出来容易，半年后还能不能在一个地方改完，才决定这份逻辑值不值得共用。

浏览器里还是那张卡片，点一次，计数从 0 跳到了 2。四种小程序的组件 JS 都出现了 `this.data.count + 2`，三份原生界面源码里的加法也跟着变了。有个细节倒是容易漏，按钮上依旧写着「+1」。它是视图里写死的文本。真要上线这个改动，我还得把按钮文案改掉。一次点击就能看出来，示例里原来有两个各管各的「1」。

真要让各端长得不一样，页面仍然可以只引用 `CardComponent`。比如微信需要一张专用卡片，就给它的子类加上 `@MiniprogramWeixin()`。构建时先找当前端的实现，再找这一类平台的通用实现，最后才用业务基类。脚手架恰好没有单独写鸿蒙卡片。运行 `bun run build:harmony --report-components`，报告会告诉你最后选中了 `CardAppComponent`，来源是 App 通用实现。遇到「怎么渲染成了这张卡片」，这条命令比挨个翻子类快。

回到购物车，桌面版可以把数量和加减按钮排成一行，手机上则可以把操作收进卡片底部。两种视图都调用同一个数量更新方法。如果下个需求是「每人限购五件」，上限就有了一个明确的归属。这样的分工也给设计留出了余地，手机端为拇指挪一下按钮，不用带着桌面端一起重排。

## 我怎样和 Codex 验收这个框架

「让这个按钮跨端工作」很难验收。我给 Codex 的要求会落到具体文件上。比如改完步长，先去微信组件里找更新状态的方法，再去 SwiftUI 按钮里找那行加法。两处的值都变成了 2，这个改动才有了可以核对的结果。要是只收到一句「已支持 iOS」，我还得接着问，具体是生成了源码、通过了 Xcode 编译，还是已经在手机上点过？

仓库里有个我很喜欢的测试。它让两个子类同时声明自己是这张卡片的移动 Web 实现，然后要求组件选择器报冲突。想象一个人提交了新版卡片，另一个人忘了删旧版，如果允许「最后扫到谁就用谁」，一次文件改名就可能让页面换个样子。有了这条用例，Codex 改完选择逻辑就能自查，后来接手的人也知道为什么这里必须报错。

我还试了一个故意为难编译器的改动，给计数方法加上 `@Debounce(300)`，让连续点击只在最后一次停下来后执行。微信工程照常生成，构建 iOS 时，编译器却停在卡片源码第 10 行，给出的原因是「原生 App 不支持 Debounce 方法调度」。如果它悄悄把这个装饰器丢掉，两个端都能画出一模一样的按钮，点快一点，业务结果就会不一样。

对于网页和小程序共用的页面，我会先挑一块交互明确的组件，把生成的模板放到对应开发者工具里调试。原生 App 生成器目前只支持能静态分析的单页组件。我在这里验证到了 SwiftUI、Compose 和 ArkUI 工程源码这一层，安装、启动和真机交互仍要在各自的工具链里验收。

## 在空目录里复现

本次用的是 Bun 1.4.0、`transone` 0.12.0 和 `transone-cli` 0.13.0。下面这几条命令会新建同一份示例，生成网页、微信小程序和 iOS 工程。

```sh
mkdir transone-demo && cd transone-demo
bunx --package transone-cli@0.13.0 transone create
bun install
bun run build:web
bun run build:weixin
bun run build:ios
```

构建完可以直接看 `dist/build`。先在 `mp-weixin` 里找 `card-component.wxml`，再对照 `app-ios` 里的 `ContentView.swift`。想点点看就运行 `bun run dev`，修改 `src/components/card/CardComponent.ts` 里的步长，自己试一次。同一个项目还带了另外五个端的构建脚本，都在 `package.json` 里。

如果想看计数器以外的用法，可以打开 TransOne 自己搭的文档站。站里的开关和输入框用的是 `transone-ui`，折线图则由 `transone-chart` 绘制。开关示例尤其适合顺着代码读。开关接收父组件传进来的值，点击后把新值随事件送回去，父组件更新状态，旁边的说明文字也从「已开启」变成「已关闭」。从这里再回头看购物车，商品卡片怎样把数量变化告诉页面，就有了一个现成的例子。

![TransOne 本地构建的文档站，使用 transone-chart 绘制折线图示例](images/docs-chart.png)

*文档站的折线图示例，图中使用组件自带的演示数据。*

在线文档在 GitHub Pages。[geektech-team.github.io/transone/](https://geektech-team.github.io/transone/) · [仓库里的组件说明](https://github.com/geektech-team/transone/blob/main/docs/platform-components.md)

如果你也有一块正在几个端重复维护的组件，欢迎带着例子来讨论。喜欢这个项目的话，也欢迎在 GitHub 给 TransOne 点个 Star。[geektech-team/transone](https://github.com/geektech-team/transone)
