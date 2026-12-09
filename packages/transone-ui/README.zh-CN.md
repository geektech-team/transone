# transone-ui

**简体中文** · [English](./README.md)

跨端 UI 组件库使用 **一份 TypeScript 源码**，经 [transone-cli](https://www.npmjs.com/package/transone-cli) 构建为 Web、微信、支付宝、抖音和小红书小程序产物。

26 个组件按用途分为五类。

- **通用** — `TuButton` 按钮、`TuSwitch` 开关
- **输入** — `TuInput` 输入框、`TuTextarea` 多行输入框、`TuStepper` 步进器、`TuCheckbox` 复选框、`TuRadio` 单选框、`TuDatePicker` 时间选择器、`TuDateRangePicker` 时间范围选择器
- **展示** — `TuTag` 标签、`TuBadge` 徽标、`TuCell` 单元格（默认铺满整行）、`TuProgress` 进度条、`TuEmpty` 空状态、`TuAvatar` 头像、`TuSkeleton` 骨架屏
- **布局** — `TuSearchBar` 搜索栏、`TuTabs` 标签页、`TuNavbar` 导航栏、`TuCarousel` 走马灯、`TuDivider` 分割线
- **交互** — `TuPopup` 弹出层、`TuToast` 轻提示、`TuModal` 确认弹窗、`TuActionSheet` 动作面板、`TuAlert` 行内提示

组件的业务值由父级维护，交互通过自定义事件回传。API 与用法见 docs 站（`docs/` 或 `npm i transone-ui` 后查看）与 `playground/ui-demo` 演示。

- 运行时：依赖 `transone`（>= 0.1.2，peerDependency）
- 包名：`transone-ui`（无 scope）
- 版本：0.1.0
- 技术栈：Bun + 纯 TypeScript，零运行时依赖（仅依赖 transone 本身）

## 安装

```bash
bun add transone-ui
# 或 npm / pnpm / yarn
```

## 快速上手

```ts
import { Component, createComponent, h } from 'transone';
import { TuButton, TuInput, TuPopup } from 'transone-ui';

class MyPage extends Component {
  protected initState() {
    return { text: '', popupVisible: false };
  }

  protected render() {
    return h('div', { className: 'page' }, [
      createComponent({
        component: TuInput,
        props: { value: this.state.text, clearable: true },
        emitters: { input: (v: string) => (this.state.text = v) },
      }),
      createComponent({
        component: TuButton,
        props: { type: 'primary' },
        children: ['打开弹层'],
        emitters: { click: () => (this.state.popupVisible = true) },
      }),
      createComponent({
        component: TuPopup,
        props: { visible: this.state.popupVisible, position: 'bottom' },
        children: [h('div', {}, ['弹层内容'])],
        emitters: { close: () => (this.state.popupVisible = false) },
      }),
    ]);
  }
}
```

> 组件采用**受控数据流**。父级维护业务值，并使用 `emitters` 接收 `click`、`change`、`input` 和 `close` 等自定义事件。

## 组件 API

### TuButton

| 属性 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `type` | `default \| primary \| success \| warning \| danger` | `default` | 类型 |
| `size` | `small \| medium \| large` | `medium` | 尺寸 |
| `disabled` | `boolean` | `false` | 禁用，不响应点击 |
| `loading` | `boolean` | `false` | 加载中，内容替换为 `loadingText` |
| `loadingText` | `string` | `加载中…` | 加载文案 |
| `block` | `boolean` | `false` | 块级（占满父容器宽度） |
| `plain` | `boolean` | `false` | 朴素（透明底 + 描边） |
| `round` | `boolean` | `false` | 圆角胶囊 |
| `children` | `Array<VNode \| string>` | — | 按钮内容（插槽） |

事件：`click`（disabled / loading 时不触发）。

### TuSwitch

| 属性 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `checked` | `boolean` | `false` | 选中态（受控） |
| `disabled` | `boolean` | `false` | 禁用 |
| `activeColor` | `string` | `var(--tu-primary, #1677ff)` | 选中轨道颜色 |
| `size` | `small \| medium \| large` | `medium` | 尺寸 |

事件：`change`，回传切换后的布尔值（`!checked`）。

### TuTag

| 属性 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `type` | `default \| primary \| success \| warning \| danger \| info` | `default` | 类型 |
| `plain` | `boolean` | `false` | 朴素样式 |
| `round` | `boolean` | `false` | 圆角胶囊 |
| `closable` | `boolean` | `false` | 显示关闭按钮 |
| `name` | `string \| number` | — | 关闭时回传的标识，用于列表删除场景 |

事件：`close`，回传 `name`。

### TuProgress

| 属性 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `percent` | `number` | `0` | 进度 0–100（越界自动收敛） |
| `showText` | `boolean` | `true` | 显示百分比文字 |
| `textInside` | `boolean` | `false` | 文字置于条内 |
| `strokeWidth` | `number` | `8` | 轨道高度（px） |
| `color` | `string` | `var(--tu-primary, #1677ff)` | 进度条颜色 |
| `trackColor` | `string` | `var(--tu-track, #ebedf0)` | 轨道颜色 |

### TuInput

| 属性 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `value` | `string` | `''` | 输入值（受控） |
| `placeholder` | `string` | — | 占位文案 |
| `type` | `text \| password \| number` | `text` | 输入类型 |
| `disabled` | `boolean` | `false` | 禁用 |
| `readonly` | `boolean` | `false` | 只读（小程序端映射为 disabled） |
| `maxlength` | `number` | — | 最大长度 |
| `clearable` | `boolean` | `false` | 非空时显示清空按钮 |
| `size` | `small \| medium \| large` | `medium` | 尺寸 |
| `width` | 像素字符串 | `100%` | 容器宽度，例如 `'240px'` |

事件：`input` / `change` / `focus` / `blur` / `confirm`。`input` 与 `change` 回传字符串值（已归一化 Web 的 `e.target.value` 与小程序 `e.detail.value`）；点击清空按钮回传 `''`。

### TuDatePicker 和 TuDateRangePicker

两个组件均支持 `mode`、`value`、`placeholder` 和 `disabled`。模式与值格式分别为 `year`（`YYYY`）、`month`（`YYYY-MM`）、`date`（默认，`YYYY-MM-DD`）、`time`（`HH:mm`）和 `datetime`（`YYYY-MM-DD HH:mm`）。

`TuDatePicker` 的受控值为字符串，确认后通过 `change` 回传。`TuDateRangePicker` 的受控值为 `[string, string]`。用户先确认开始值，再确认结束值，结束值可以等于开始值。完成后通过 `change` 回传完整范围。取消时触发 `cancel` 并保留已确认的值。

### TuTextarea

父级通过 `value` 控制多行文本，通过 `input` 接收完整字符串。获得和失去焦点时分别触发 `focus` 和 `blur`。使用 `placeholder` 显示占位文案，用 `maxlength` 限制长度，用 `showCount` 显示字符数。默认显示三行并铺满容器，可用 `rows` 或像素宽度 `width` 调整。支持 `disabled` 和 `readonly`。

### TuStepper

父级通过 `value` 控制数值，通过 `change` 接收调整结果。默认初始值为 `min`，下限为 `0`，步长 `step` 为 `1`。可以用 `max` 设置上限。步长支持小数，`disabled` 会禁用两个按钮。

### TuAvatar

用 `src` 传入图片地址，用 `alt` 提供替代文本。图片缺失或加载失败时显示 `text`。默认形状 `shape` 为 `round`，尺寸 `size` 为 40 px。把 `shape` 设为 `square` 可显示方形头像。

### TuSkeleton

骨架屏默认显示三行文本占位。用 `rows` 调整行数，最多 12 行。设置 `avatar` 可显示圆形头像占位。父级把 `loading` 设为 `false` 后，组件显示通过 `children` 传入的默认插槽。

### TuDivider

水平分割线铺满容器宽度。可用 `label` 在中央显示文字。

### TuAlert

用 `type` 设置提示类型，可选 `info`（默认）、`success`、`warning` 和 `danger`。用 `title` 和 `description` 设置提示文字。启用 `closable` 后，关闭按钮触发 `close`，由父级隐藏或移除提示。

### TuCarousel

| 属性 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `active` | `number` | `0` | 当前页索引（受控） |
| `count` | `number` | `0` | 插槽中的页数；每个直接子节点对应一页 |
| `indicatorIndexes` | `number[]` | `[]` | 指示点索引数组（小程序端循环渲染需要显式传入，如 `[0, 1, 2]`） |
| `indicators` | `boolean` | `true` | 是否显示并允许点击页码指示点 |
| `loop` | `boolean` | `false` | 是否允许首尾循环切换 |
| `swipeThreshold` | `number` | `40` | 触发切页的最小滑动距离（px） |
| `children` | `Array<VNode \| string>` | — | 各页内容（插槽）；每个子节点是一页 |

事件：`change`，回传目标页索引。滑动或点击指示点只发出事件，父组件更新 `active` 后才切换页面。每页根节点需带 `tu-carousel__slide` 类并适配容器宽度。小程序静态模板不能在组件内按数字生成数组；需要指示点时，请从父组件状态传入与页数对应的 `indicatorIndexes` 数组（不要直接用属性字面量传数组）。

### TuPopup

| 属性 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `visible` | `boolean` | `false` | 是否显示（受控） |
| `position` | `top \| right \| bottom \| left` | `bottom` | 弹出方向 |
| `mask` | `boolean` | `true` | 显示遮罩 |
| `maskClosable` | `boolean` | `true` | 点击遮罩关闭（触发 `close`） |
| `round` | `boolean` | `false` | 面板圆角（底部/顶部弹出时生效） |
| `children` | `Array<VNode \| string>` | — | 面板内容（插槽） |

事件：`close`。隐藏态通过 CSS `visibility` + `transform` + `transition` 实现，`pointer-events: none` 隔离交互；动画时长由主题令牌控制。

## 跨端注意事项

1. **插槽内的动态文本**：小程序端插槽内容编译在父级 wxml 中、绑定父级数据；Web 端插槽内容绑定的是**组件自身**的 state（组件 state 为空时 `{{}}` 渲染为空）。因此**不要在组件 children 插槽里写 `{{xxx}}` 模板插值**，改用模板表达式字符串，例如 `` [`计数：${this.state.count}`] ``（双端都编译/渲染正确），或将动态文本放在页面的直属节点上。
2. **`each()` 返回数组**：作为 children 时直接传入（`h('div', {}, each(...))`），不要再包一层数组字面量（Web 渲染器只铺一层 children）。
3. **子节点类型**：`children` 只接受 `VNode | string`；需要数字时先转字符串（模板表达式自动转换）。
4. **标签映射**：`div` → `view`、`span` → `text`；小程序端 `text` 内不能放 `view`/`slot`，所以 `TuTag` 根节点使用 `div`。
5. **事件回传**：组件用 `emit(name, ...args)` 回传，父级用 `createComponent({ ..., emitters: { name: (v) => this.handle(v) } })` 订阅（对象形式）。小程序端编译为页面的包装方法并绑定 `bind:name`，同名事件自动加序号避免覆盖。
6. **模板插值求值**：组件内部渲染（非插槽部分）不要使用 `{{}}`，一律通过 props 传入数据。
7. **CSS 变量**：小程序端不支持运行时注入 CSS 变量，组件内联默认值保证开箱即用；如需定制，在 `app.wxss` 的 `page` 选择器里覆盖同名变量即可（见下节）。

### 小程序端样式与交互适配要点

组件库面向微信 / 阿里 / 字节三端小程序做了以下适配，新增组件均需遵守：

- **间距不用 flex `gap`**：老内核 WebView 对 `gap` 支持不稳定，组件内间距一律用子元素 `margin` 实现（如 `Checkbox/Radio` 的 label、`Cell` 的右侧值、`Navbar` 的箭头、`Empty` 的各区块）。
- **避免高级选择器**：wxss 仅保证基础选择器稳定可用，不在样式里使用 `:not()` 等；需要条件样式时用类名（`--checked` / `--visible` 等）或 `directions.show` 切换。
- **安全区双声明**：`env(safe-area-inset-bottom)` 带 fallback 第二参数的写法在部分端解析失败，先写固定值兜底、再写 `calc(env(safe-area-inset-bottom) + Npx)` 覆盖（见 `ActionSheet`）。
- **列表取数用 `dataIndex` 属性**：`h(..., { dataIndex: index }, [], { click: (e) => this.onTap(e) })`——mp 编译为 `data-index="{{index}}"`，Web 端自动转为 `data-index`，回调统一从 `e.currentTarget.dataset.index` 读取（`Tabs` / `ActionSheet`）。
- **搜索确认键**：`TuSearchBar` 提供 `confirmType`（小程序键盘确认键文案，如 `'search'`），Web 端忽略；回车触发 `search` 事件。
- **行内 style 的 CSS 变量**：若端上不解析行内 `var()`，同属性在 wxss 类中有默认值兜底，定制主题优先在 `app.wxss` 覆盖令牌。
- **弹层定位**：`Toast` / `Modal` / `ActionSheet` / `Popup` 使用 `position: fixed` 渲染于组件内部，层级统一为 `--tu-popup-z-index`（默认 1000），避免与页面内容互相遮挡。

## 主题定制

设计令牌定义在 `lib/theme.ts`：

| 变量 | 默认值 | 用途 |
| --- | --- | --- |
| `--tu-primary` | `#1677ff` | 主色 |
| `--tu-success` | `#00b578` | 成功色 |
| `--tu-warning` | `#ff8f1f` | 警告色 |
| `--tu-danger` | `#ff3141` | 危险色 |
| `--tu-info` | `#909399` | 信息色 |
| `--tu-text` | `#323233` | 主文字色 |
| `--tu-border` | `#ebedf0` | 边框色 |
| `--tu-track` | `#ebedf0` | 轨道色 |
| `--tu-white` | `#ffffff` | 白色 |
| `--tu-radius-sm/md/lg` | `4/8/12px` | 圆角 |
| `--tu-duration-fast/normal/slow` | `0.15/0.3/0.5s` | 动画时长 |
| `--tu-zindex-popup` | `1000` | 弹层层级 |

- **Web**：调用 `injectTuTheme()`（可在入口执行一次），会向 `<head>` 注入 `style[data-tu-theme]` 默认令牌；传入覆盖对象可自定义：

  ```ts
  import { injectTuTheme } from 'transone-ui';
  injectTuTheme({ '--tu-primary': '#ff6600' });
  ```

- **小程序**：在 `app.wxss` 的 `page` 选择器中覆盖：

  ```css
  page {
    --tu-primary: #ff6600;
  }
  ```

## 包 `source` 字段约定（CLI 编译依赖）

`transone-cli` 编译小程序时，会从 `node_modules/<包>/package.json` 读取 `"source"` 字段定位该包的 TypeScript 入口，再沿 `export` / re-export 链解析组件类的实际文件。因此发布组件库时必须声明：

```json
{
  "name": "transone-ui",
  "source": "./lib/index.ts",
  "peerDependencies": { "transone": ">=0.1.2" }
}
```

> 注意：只有 `source` 指向的入口及其 re-export 链中的类会被静态编译分析；组件类的 `render()` / `initState()` / `initStyles()` 需保持静态可分析（字面量、三元、`&&`、`each` 等受支持语法），方法体独立翻译、不能闭包捕获。

## 开发

```bash
# 构建 dist（类型声明 + Bun.build）
bun run --cwd packages/transone-ui build

# 组件运行时测试（Web DOM 环境）
bun test packages/transone-ui/tests/components.test.ts

# 演示页整页集成测试（覆盖受控数据流）
bun test packages/transone-ui/tests/demo-integration.test.ts
```

演示项目位于 `playground/ui-demo`，覆盖全部组件与受控交互，可分别构建 Web / 微信 / 阿里 / 字节产物：

```bash
bun run --cwd playground/ui-demo build:web        # dist/web
bun run --cwd playground/ui-demo build:weixin     # dist/build/mp-weixin
bun run --cwd playground/ui-demo build:alipay     # dist/build/mp-alipay
bun run --cwd playground/ui-demo build:bytedance  # dist/build/mp-bytedance
```
