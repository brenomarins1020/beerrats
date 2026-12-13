export function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty">
      <img src="/rat-square.jpg" alt="" />
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  )
}
