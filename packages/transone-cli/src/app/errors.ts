import { basename } from 'node:path';
import type { Node } from 'typescript';

export function nativeError(filePath: string, message: string): Error {
  return new Error(`[transone app] ${basename(filePath)}: ${message}`);
}

export function nativeErrorAt(node: Node, message: string): Error {
  const source = node.getSourceFile();
  const { line, character } = source.getLineAndCharacterOfPosition(
    node.getStart(source)
  );
  return new Error(
    `[transone app] ${source.fileName}:${line + 1}:${character + 1} ${message}`
  );
}
