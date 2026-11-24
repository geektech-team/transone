import { Div, H3, P, slot, Web, type VNode } from 'transone';
import { CardComponent } from './Card';

@Web()
export class CardWebComponent extends CardComponent {
  protected render(): VNode {
    return Div({
      props: { className: 'card-host' },
      children: [
        H3({
          props: { className: 'card-title' },
          children: [this.props.title],
        }),
        P({ children: ['Web Card'] }),
        Div({ props: { className: 'card-body' }, children: [slot('default')] }),
      ],
    });
  }
}
