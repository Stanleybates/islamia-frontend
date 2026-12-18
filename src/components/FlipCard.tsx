import { useEffect, useRef, useState } from "react";
import "./FlipCard.css";

function Half({ cls, tint, value }: { cls: string; tint: string; value: string }) {
  return (
    <div className={`fc-half ${cls} bg-card`}>
      <i className={`absolute inset-0 ${tint}`} />
      <span className="font-heading text-primary">{value}</span>
    </div>
  );
}

export default function FlipCard({ value, label }: { value: string; label: string }) {
  const [prev, setPrev] = useState(value);
  const [flip, setFlip] = useState(false);
  const last = useRef(value);

  useEffect(() => {
    if (last.current === value) return;
    setPrev(last.current);
    last.current = value;
    setFlip(true);
    const t = setTimeout(() => { setFlip(false); setPrev(value); }, 620);
    return () => clearTimeout(t);
  }, [value]);

  return (
    <div>
      <div className={`fc-card${flip ? " fc-flip" : ""}`}>
        <Half cls="fc-top" tint="bg-primary/10" value={value} />
        <Half cls="fc-bottom" tint="bg-primary/20" value={flip ? prev : value} />
        <Half cls="fc-flip-top" tint="bg-primary/10" value={prev} />
        <Half cls="fc-flip-bottom" tint="bg-primary/20" value={value} />
        <div className="fc-line bg-background" />
      </div>
      <p className="text-xs text-muted-foreground mt-2">{label}</p>
    </div>
  );
}
