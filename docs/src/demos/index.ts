import type { AnyComponentConstructor } from 'transone';
import { DemoButton } from './button';
import { DemoSwitch } from './switch';
import { DemoTags } from './tag';
import { DemoProgress } from './progress';
import { DemoInput } from './input';
import { DemoPopup } from './popup';
import { DemoToast } from './toast';
import { DemoModal } from './modal';
import { DemoActionSheet } from './action-sheet';
import { DemoCheckbox } from './checkbox';
import { DemoRadio } from './radio';
import { DemoDatePicker, DemoDateRangePicker } from './date-picker';
import { DemoSearchBar } from './search-bar';
import { DemoBadge } from './badge';
import { DemoCell } from './cell';
import { DemoEmpty } from './empty';
import { DemoTabs } from './tabs';
import { DemoNavbar } from './navbar';
import {
  DemoAlert,
  DemoAvatar,
  DemoDivider,
  DemoSkeleton,
  DemoStepper,
  DemoTextarea,
} from './foundations';
import { DemoChartLine } from './chart-line';
import { DemoChartBar } from './chart-bar';
import { DemoChartPie } from './chart-pie';
import { DemoChartRadar } from './chart-radar';
import { DemoChartFunnel } from './chart-funnel';
import { DemoChartGauge } from './chart-gauge';
import { DemoChartScatter } from './chart-scatter';

/**
 * Live demo 注册表：docs 组件页的 demo(id) 块据此解析出宿主组件。
 * key 与组件页 path 的末段一致，图表使用 chart- 前缀。
 */
export const demoRegistry: Record<string, AnyComponentConstructor> = {
  button: DemoButton,
  switch: DemoSwitch,
  tag: DemoTags,
  progress: DemoProgress,
  input: DemoInput,
  textarea: DemoTextarea,
  stepper: DemoStepper,
  popup: DemoPopup,
  toast: DemoToast,
  modal: DemoModal,
  'action-sheet': DemoActionSheet,
  checkbox: DemoCheckbox,
  radio: DemoRadio,
  'date-picker': DemoDatePicker,
  'date-range-picker': DemoDateRangePicker,
  'search-bar': DemoSearchBar,
  badge: DemoBadge,
  avatar: DemoAvatar,
  skeleton: DemoSkeleton,
  cell: DemoCell,
  empty: DemoEmpty,
  tabs: DemoTabs,
  navbar: DemoNavbar,
  divider: DemoDivider,
  alert: DemoAlert,
  'chart-line': DemoChartLine,
  'chart-bar': DemoChartBar,
  'chart-pie': DemoChartPie,
  'chart-radar': DemoChartRadar,
  'chart-funnel': DemoChartFunnel,
  'chart-gauge': DemoChartGauge,
  'chart-scatter': DemoChartScatter,
};
