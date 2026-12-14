export default function UpDown({ index, length, onMove, disabled }) {
  return (
    <span className="updown">
      <button type="button" title="上移" disabled={disabled || index === 0} onClick={() => onMove(index, -1)}>↑</button>
      <button type="button" title="下移" disabled={disabled || index === length - 1} onClick={() => onMove(index, 1)}>↓</button>
    </span>
  );
}
