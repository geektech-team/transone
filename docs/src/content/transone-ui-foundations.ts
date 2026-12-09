import {
  apiTable,
  codeBlock,
  demo,
  heading,
  inlineCode,
  paragraph,
  type DocPage,
} from './types';

export const uiTextareaPage: DocPage = {
  path: '/ui/textarea',
  title: 'TuTextarea 多行输入框',
  description: '受控多行文本输入，支持字符数、长度限制、只读与固定宽度。',
  section: 'ui',
  order: 22,
  body: [
    heading(1, 'TuTextarea'),
    paragraph(
      '文本由父级通过 ',
      inlineCode('value'),
      ' 维护。按回车可换行。设置 ',
      inlineCode('showCount'),
      ' 后，输入框会显示字符数。'
    ),
    demo('textarea'),
    apiTable('属性', [
      { name: 'value', type: 'string', description: '受控文本，默认为空字符串。' },
      { name: 'placeholder', type: 'string', description: '空输入框的占位提示。' },
      { name: 'maxlength', type: 'number', description: '最大输入长度。省略时不限长度。' },
      { name: 'showCount', type: 'boolean', description: '是否显示字符数。默认 false。' },
      { name: 'rows', type: 'number', description: '可见文本行数。默认 3。' },
      { name: 'width', type: '像素字符串', description: '默认铺满父容器。可设为 240px 等固定宽度。' },
      { name: 'disabled', type: 'boolean', description: '禁用输入。默认 false。' },
      { name: 'readonly', type: 'boolean', description: 'Web 使用只读输入，小程序禁止编辑。默认 false。' },
    ]),
    apiTable('事件', [
      { name: 'input', type: '(value: string) => void', description: '回传完整文本。' },
      { name: 'focus', type: '() => void', description: '获得焦点。' },
      { name: 'blur', type: '() => void', description: '失去焦点。' },
    ]),
    heading(2, '实例'),
    codeBlock('ts', `createComponent({
  component: TuTextarea,
  props: { value: this.state.note, maxlength: 80, showCount: true },
  emitters: { input: (value) => this.updateNote(value) },
})`),
  ],
};

export const uiStepperPage: DocPage = {
  path: '/ui/stepper',
  title: 'TuStepper 步进器',
  description: '用加减按钮调整受控数值，支持上下限和小数步长。',
  section: 'ui',
  order: 23,
  body: [
    heading(1, 'TuStepper'),
    paragraph(
      '加减按钮按 ',
      inlineCode('step'),
      ' 调整数值。达到上限或下限时，相应方向的按钮禁用。父级收到 ',
      inlineCode('change'),
      ' 后更新 ',
      inlineCode('value'),
      '。'
    ),
    demo('stepper'),
    apiTable('属性', [
      { name: 'value', type: 'number', description: '受控数值。默认取 min。' },
      { name: 'min', type: 'number', description: '下限，默认 0。' },
      { name: 'max', type: 'number', description: '上限。省略时不限。' },
      { name: 'step', type: 'number', description: '每次调整的正数步长，支持小数。默认 1。' },
      { name: 'disabled', type: 'boolean', description: '禁用两个按钮。默认 false。' },
    ]),
    apiTable('事件', [
      { name: 'change', type: '(value: number) => void', description: '回传调整后的数值。' },
    ]),
    heading(2, '实例'),
    codeBlock('ts', `createComponent({
  component: TuStepper,
  props: { value: this.state.quantity, min: 1, max: 10 },
  emitters: { change: (value) => this.updateQuantity(value) },
})`),
  ],
};

export const uiAvatarPage: DocPage = {
  path: '/ui/avatar',
  title: 'TuAvatar 头像',
  description: '展示圆形或方形头像，图片加载失败时显示文字。',
  section: 'ui',
  order: 24,
  body: [
    heading(1, 'TuAvatar'),
    paragraph(
      '图片按头像边框裁切。省略图片或加载失败时，头像显示 ',
      inlineCode('text'),
      '。'
    ),
    demo('avatar'),
    apiTable('属性', [
      { name: 'src', type: 'string', description: '头像图片地址。' },
      { name: 'text', type: 'string', description: '图片缺失或加载失败时显示的文字。' },
      { name: 'size', type: 'number', description: '头像边长，单位 CSS 像素。默认 40。' },
      { name: 'shape', type: 'round | square', description: '圆形或方形。默认 round。' },
      { name: 'alt', type: 'string', description: '图片的替代文本。' },
    ]),
    heading(2, '实例'),
    codeBlock('ts', `createComponent({
  component: TuAvatar,
  props: { src: this.state.avatarUrl, text: '林', alt: '林遥的头像' },
})`),
  ],
};

export const uiSkeletonPage: DocPage = {
  path: '/ui/skeleton',
  title: 'TuSkeleton 骨架屏',
  description: '加载期间显示占位行，加载结束后显示插槽内容。',
  section: 'ui',
  order: 25,
  body: [
    heading(1, 'TuSkeleton'),
    paragraph(
      '加载期间显示文本占位行，可同时显示头像占位。父级把 ',
      inlineCode('loading'),
      ' 设为 ',
      inlineCode('false'),
      ' 后，组件显示默认插槽内容。'
    ),
    demo('skeleton'),
    apiTable('属性', [
      { name: 'loading', type: 'boolean', description: '是否显示骨架。默认 true。' },
      { name: 'rows', type: 'number', description: '占位行数。默认 3，最多 12。' },
      { name: 'avatar', type: 'boolean', description: '是否显示圆形头像占位。默认 false。' },
    ]),
    apiTable('插槽', [
      { name: 'default', type: 'VNode | string | Array<VNode | string>', description: '加载完成后显示的内容。使用 createComponent 的 children 传入。' },
    ]),
    heading(2, '实例'),
    codeBlock('ts', `createComponent({
  component: TuSkeleton,
  props: { loading: this.state.loading, rows: 2, avatar: true },
  children: [h('div', {}, ['资料已加载'])],
})`),
  ],
};

export const uiDividerPage: DocPage = {
  path: '/ui/divider',
  title: 'TuDivider 分割线',
  description: '占满一行的水平分割线，可显示居中标签。',
  section: 'ui',
  order: 26,
  body: [
    heading(1, 'TuDivider'),
    paragraph(
      '分割线占满容器宽度。设置 ',
      inlineCode('label'),
      ' 后，文字显示在两侧线段之间。'
    ),
    demo('divider'),
    apiTable('属性', [
      { name: 'label', type: 'string', description: '可选的居中文案。' },
    ]),
    heading(2, '实例'),
    codeBlock('ts', `createComponent({
  component: TuDivider,
  props: { label: '历史消息' },
})`),
  ],
};

export const uiAlertPage: DocPage = {
  path: '/ui/alert',
  title: 'TuAlert 行内提示',
  description: '在内容区域显示状态提示，支持标题、说明和关闭操作。',
  section: 'ui',
  order: 27,
  body: [
    heading(1, 'TuAlert'),
    paragraph(
      '行内提示随内容一起展示。启用关闭按钮后，父级通过 ',
      inlineCode('close'),
      ' 事件移除或隐藏提示。'
    ),
    demo('alert'),
    apiTable('属性', [
      { name: 'type', type: 'info | success | warning | danger', description: '提示类型。默认 info。' },
      { name: 'title', type: 'string', description: '提示标题。' },
      { name: 'description', type: 'string', description: '补充说明。' },
      { name: 'closable', type: 'boolean', description: '是否显示关闭按钮。默认 false。' },
    ]),
    apiTable('事件', [
      { name: 'close', type: '() => void', description: '点击关闭按钮时触发。' },
    ]),
    heading(2, '实例'),
    codeBlock('ts', `createComponent({
  component: TuAlert,
  props: { type: 'warning', title: '有未保存的修改', closable: true },
  directions: { if: this.state.showAlert },
  emitters: { close: () => this.dismissAlert() },
})`),
  ],
};
