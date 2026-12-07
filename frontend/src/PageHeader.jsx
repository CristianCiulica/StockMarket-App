export default function PageHeader({ title, description, back = false, icon, children }) {
  return <header className={back ? 'screen-heading has-back' : 'screen-heading'}>
    {back && <a className="back icon-action" href="#/market" aria-label="Back to stocks"><span aria-hidden="true" /></a>}
    {icon}
    <h1 className="screen-title">{title}</h1>
    {description && <p className="screen-description muted">{description}</p>}
    {children && <div className="screen-actions">{children}</div>}
  </header>
}
