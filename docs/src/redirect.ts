import { renderHtmlDocument } from 'transone';
import { deriveDocBase, setDocBasePath, withDocBasePath } from './base';
import { docRedirects, normalizeDocPath } from './content';

export const app = {
  renderHtmlDocument(): string {
    const pathname = window.location.pathname;
    const base = deriveDocBase(pathname, [...docRedirects.keys()]);
    const route = normalizeDocPath(pathname.slice(base.length));
    const target = docRedirects.get(route);
    if (target === undefined) {
      throw new Error(`Unknown documentation redirect: ${pathname}`);
    }

    setDocBasePath(base);
    const href = withDocBasePath(target);
    return renderHtmlDocument({
      lang: 'zh-CN',
      title: 'TransOne 文档已迁移',
      head: [
        {
          tag: 'meta',
          attributes: { 'http-equiv': 'refresh', content: `0;url=${href}` },
        },
        { tag: 'link', attributes: { rel: 'canonical', href } },
      ],
      body: { tag: 'a', props: { href }, children: ['前往新版文档'] },
    });
  },
};
