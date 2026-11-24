import { P, Section, WebPc, type VNode } from 'transone';
import { CardWebComponent } from './CardWeb';

@WebPc()
export class CardPcComponent extends CardWebComponent {
  protected render(): VNode {
    return Section({
      props: { style: { maxWidth: '960px' } },
      children: [P({ children: ['PC Web Card'] }), super.render()],
    });
  }
}
