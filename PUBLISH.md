# 发布

发布命令默认选择 `transone` 和 `transone-cli`，两个包分别基于自身当前版本升版。

```bash
bun run release                        # 默认：transone 和 transone-cli 各自 patch 升版 + 构建 + 发布
bun run release --bump minor           # 指定 major | minor | patch
bun run release --pkg transone         # 只发布框架 transone（同步脚手架中的框架版本引用）
bun run release --pkg transone-cli     # 只发布编译器 transone-cli
bun run release --pkg transone-ui      # 只发布组件库 transone-ui
bun run release --pkg transone-chart   # 只发布图表库 transone-chart
bun run release --pkg transone,transone-ui --bump minor   # 指定多个包，各自独立升版
bun run release --no-publish           # 只升版 + 构建
bun run release --dry-run              # 校验版本引用并预览发布计划
```

- `--pkg` 可重复指定，也可通过逗号传入多个包。构建和发布均按 `transone` → `transone-cli` → `transone-ui` → `transone-chart` 的顺序处理所选包，每个包处理一次。
- 发布框架或编译器时会同步脚手架中的对应版本引用。`--dry-run` 会在不写文件、不执行子命令的情况下展示同一份计划。
