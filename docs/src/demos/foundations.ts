import { createComponent, h, type VNode } from 'transone';
import {
  TuAlert,
  TuAvatar,
  TuButton,
  TuCell,
  TuDivider,
  TuSkeleton,
  TuStepper,
  TuTextarea,
} from 'transone-ui';
import { DemoHost } from './DemoHost';

export class DemoTextarea extends DemoHost<{ note: string }> {
  protected initState(): { note: string } {
    return { note: '' };
  }

  protected renderDemo(): VNode {
    return createComponent({
      component: TuTextarea,
      props: {
        value: this.state.note,
        placeholder: '输入项目备注',
        rows: 3,
        maxlength: 80,
        showCount: true,
      },
      emitters: {
        input: (note) => {
          if (typeof note === 'string') this.setState({ note });
        },
      },
    });
  }
}

export class DemoStepper extends DemoHost<{ value: number }> {
  protected initState(): { value: number } {
    return { value: 2 };
  }

  protected renderDemo(): VNode {
    return createComponent({
      component: TuStepper,
      props: { value: this.state.value, min: 1, max: 3, step: 0.5 },
      emitters: {
        change: (value) => {
          if (typeof value === 'number') this.setState({ value });
        },
      },
    });
  }
}

export class DemoAvatar extends DemoHost {
  protected renderDemo(): VNode {
    return h(
      'div',
      { style: { display: 'flex', flexWrap: 'wrap', gap: '16px' } },
      [
        createComponent({
          component: TuAvatar,
          props: { size: 48, text: '林', alt: '林遥' },
        }),
        createComponent({
          component: TuAvatar,
          props: { size: 48, shape: 'square', text: '陈', alt: '陈小青' },
        }),
        createComponent({
          component: TuAvatar,
          props: {
            src: 'data:image/png;base64,AA==',
            size: 48,
            text: '周',
            alt: '周予安',
          },
        }),
      ]
    );
  }
}

export class DemoSkeleton extends DemoHost<{ loading: boolean }> {
  protected initState(): { loading: boolean } {
    return { loading: true };
  }

  protected renderDemo(): VNode {
    return h(
      'div',
      { style: { display: 'grid', gap: '12px', width: '100%' } },
      [
        createComponent({
          component: TuButton,
          props: { size: 'small', plain: true },
          children: [this.state.loading ? '显示内容' : '显示骨架'],
          emitters: {
            click: () => this.setState({ loading: !this.state.loading }),
          },
        }),
        createComponent({
          component: TuSkeleton,
          props: { loading: this.state.loading, rows: 3, avatar: true },
          children: [
            createComponent({
              component: TuCell,
              props: { title: '林遥', label: '项目负责人', value: '已同步' },
            }),
          ],
        }),
      ]
    );
  }
}

export class DemoDivider extends DemoHost {
  protected renderDemo(): VNode {
    return h('div', { style: { width: '100%' } }, [
      h('p', {}, ['最新消息']),
      createComponent({
        component: TuDivider,
        props: { label: '历史消息' },
      }),
      h('p', {}, ['审核已通过']),
      createComponent({ component: TuDivider }),
      h('p', {}, ['申请已提交']),
    ]);
  }
}

export class DemoAlert extends DemoHost<{ visible: boolean }> {
  protected initState(): { visible: boolean } {
    return { visible: true };
  }

  protected renderDemo(): VNode {
    return h(
      'div',
      { style: { display: 'grid', gap: '12px', width: '100%' } },
      [
        createComponent({
          component: TuAlert,
          props: { type: 'success', title: '资料已同步' },
        }),
        this.state.visible
          ? createComponent({
              component: TuAlert,
              props: {
                type: 'warning',
                title: '有未保存的修改',
                description: '离开页面前请先保存。',
                closable: true,
              },
              emitters: { close: () => this.setState({ visible: false }) },
            })
          : createComponent({
              component: TuButton,
              props: { size: 'small', plain: true },
              children: ['重新显示提示'],
              emitters: { click: () => this.setState({ visible: true }) },
            }),
      ]
    );
  }
}
