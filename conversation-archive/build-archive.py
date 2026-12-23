#!/usr/bin/env python3
"""从会话轨迹 trajectory.jsonl 生成可读的对话记录 Markdown 并打包。

用法:
    python3 build-archive.py <trajectory.jsonl> <output_dir>

轨迹文件每行一个 JSON 对象，包含 role（user / assistant / tool）、content、tool_calls、tool_call_id。
"""
import json, sys, os, zipfile, collections
from datetime import date

def main(src, outdir):
    rows = [json.loads(l) for l in open(src, encoding='utf-8') if l.strip()]
    turns, cur = [], None
    for d in rows:
        r = d.get('role')
        if r == 'user':
            cur = {'user': d.get('content') or '', 'assistant': [], 'tools': collections.Counter()}
            turns.append(cur)
        elif cur is None:
            continue
        elif r == 'assistant':
            c = d.get('content')
            if c and str(c).strip():
                cur['assistant'].append(str(c).strip())
            for tc in (d.get('tool_calls') or []):
                fn = (tc.get('function') or {}).get('name') or '?'
                cur['tools'][fn] += 1
    today = date.today().isoformat()
    md_name = f'NOIR-LUXE-对话记录-{today}.md'
    out = ['# NOIR LUXE → 声匣 · SONORA 音乐播放器 · 对话全记录\n\n',
           f'**统计**：共 {len(turns)} 轮用户消息 · 助手文本 {sum(len(t["assistant"]) for t in turns)} 条 · 工具调用 {sum(sum(t["tools"].values()) for t in turns)} 次\n\n---\n']
    for i, t in enumerate(turns, 1):
        out.append(f'\n## 第 {i} 轮\n\n### 👤 用户\n\n{str(t["user"]).strip()}\n\n### 🤖 助手\n\n')
        out.append('\n\n---\n\n'.join(t['assistant']) if t['assistant'] else '（本轮无助手文本输出）')
        if t['tools']:
            summary = ', '.join(f'{k}×{v}' for k, v in t['tools'].most_common())
            out.append(f'\n\n<sub>本轮工具调用：{summary}（共 {sum(t["tools"].values())} 次）</sub>')
        out.append('\n\n---\n')
    os.makedirs(outdir, exist_ok=True)
    md_path = os.path.join(outdir, md_name)
    open(md_path, 'w', encoding='utf-8').write(''.join(out))
    print('wrote', md_path)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
