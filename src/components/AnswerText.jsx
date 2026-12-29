import { Fragment } from "react";

// Разбираем только текст, выделение и списки. HTML из ответа не исполняется.
function inline(text) {
  return text.split(/(\*\*[^*]+\*\*|\[\d+\])/g).map((part, index) => {
    if (part.startsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (/^\[\d+\]$/.test(part)) return <sup key={index}>{part}</sup>;
    return <Fragment key={index}>{part}</Fragment>;
  });
}

function blocks(text) {
  const result = [];
  let block;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      if (block?.type === "p") block = null;
      continue;
    }
    const item = line.match(/^(\d+[.)]|[•*-])\s+(.+)/);
    const heading = line.match(/^#{1,4}\s+(.+)/);
    const type = heading ? "strong" : !item ? "p" : /^\d/.test(item[1]) ? "ol" : "ul";
    if (block?.type !== type || heading) {
      block = { type, lines: [] };
      result.push(block);
    }
    block.lines.push(item?.[2] || heading?.[1] || line);
  }
  return result;
}

export default function AnswerText({ text }) {
  return (
    <div className="answer-text">
      {blocks(text).map(({ type: Tag, lines }, index) => (
        <Tag key={index}>
          {Tag === "ul" || Tag === "ol"
            ? lines.map((line, i) => <li key={i}>{inline(line)}</li>)
            : inline(lines.join(" "))}
        </Tag>
      ))}
    </div>
  );
}
