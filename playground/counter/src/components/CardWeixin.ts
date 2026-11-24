import { MiniprogramWeixin, slot, Text, View, type VNode } from 'transone';
import { CardComponent } from './Card';

@MiniprogramWeixin()
export class CardWeixinComponent extends CardComponent {
  protected render(): VNode {
    return View({
      props: { className: 'card-host' },
      children: [
        Text({
          props: { className: 'card-title' },
          children: [this.props.title],
        }),
        Text({ children: ['Weixin Card'] }),
        View({
          props: { className: 'card-body' },
          children: [slot('default')],
        }),
      ],
    });
  }
}
