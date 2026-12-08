import { Component, type VNode } from 'transone';
import { withDocBasePath } from '../base';
import {
  SECTION_PATHS,
  SECTION_TITLES,
  findPage,
  pagesOfSection,
  uiComponentGroups,
} from '../content';

/**
 * 侧边栏导航：只展示当前分区（子包）自己的内容。
 * 进入某子包后，侧边栏仅显示该分区的父菜单（落地页）与其子页，
 * 不再罗列其他子包的内容——各子包内容相互独立。
 * 当前页高亮，父菜单随所在分区高亮。
 *
 * 与 TSone 文档站一致：内部链接使用带 base 前缀的普通 <a>，
 * 不依赖 RouterLink 的注入链（SSR 渲染文档体时无 app 上下文）。
 */
export class DocsNav extends Component<{ currentPath: string }, object> {
  protected initState(): object {
    return {};
  }

  protected initStyles(): void {}

  protected render(): VNode {
    const currentPage = findPage(this.props.currentPath);
    if (!currentPage) {
      return { tag: 'nav', props: { className: 'doc-sidebar' }, children: [] };
    }

    const { section } = currentPage;
    const landingPath = SECTION_PATHS[section];
    const groups = section === 'ui' ? uiComponentGroups : [];
    const groupedPaths = new Set(groups.flatMap(({ items }) => items.map(({ href }) => href)));
    const pages = pagesOfSection(section).filter(
      ({ path }) => path !== landingPath && !groupedPaths.has(path)
    );
    const navLink = (path: string, title: string): VNode => ({
      tag: 'a',
      props: {
        href: withDocBasePath(path),
        className: path === currentPage.path ? 'doc-nav-link active' : 'doc-nav-link',
      },
      children: [title],
    });

    return {
      tag: 'nav',
      props: { className: 'doc-sidebar' },
      children: [
        {
          tag: 'div',
          props: { className: 'doc-nav-section' },
          children: [
            {
              tag: 'a',
              props: {
                href: withDocBasePath(landingPath),
                className: 'doc-nav-parent active',
              },
              children: [SECTION_TITLES[section]],
            },
            ...pages.map(({ path, title }) => navLink(path, title)),
            ...groups.map(({ title, items }): VNode => ({
              tag: 'div',
              children: [
                { tag: 'h2', props: { className: 'doc-nav-group' }, children: [title] },
                ...items.map(({ href, title: itemTitle }) => navLink(href, itemTitle)),
              ],
            })),
          ],
        },
      ],
    };
  }
}
