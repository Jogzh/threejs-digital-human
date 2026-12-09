import { avatarActions } from '../avatar/actions'

export default function AvatarActions({ activeId, onAction }) {
  return (
    <div className="action-panel" role="group" aria-labelledby="action-heading">
      <h3 id="action-heading">互动动作</h3>
      <div className="action-grid">
        {avatarActions.map(action => (
          <button className="action-button" key={action.id} type="button"
            aria-current={activeId === action.id || undefined} onClick={() => onAction(action)}>
            <action.icon size={15} strokeWidth={1.9} aria-hidden="true" />{action.label}
          </button>
        ))}
      </div>
    </div>
  )
}
