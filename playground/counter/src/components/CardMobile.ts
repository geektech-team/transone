import { P, Section, WebMobile, type VNode } from 'transone';
import { CardWebComponent } from './CardWeb';

@WebMobile()
export class CardMobileComponent extends CardWebComponent {
  protected render(): VNode {
    return Section({
      props: { style: { width: '100%' } },
      children: [P({ children: ['Mobile Web Card'] }), super.render()],
    });
  }
}
