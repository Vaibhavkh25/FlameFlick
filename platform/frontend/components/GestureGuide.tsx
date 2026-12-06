// FlameFlick — the gesture cheat-sheet, for the active gesture style
import Modal from './Modal';
import { GESTURES, GestureStyle, POINTER_GUIDE } from '../lib/gestures';

export default function GestureGuide({ style, onClose }: { style: GestureStyle; onClose: () => void }) {
    const pointer = style === 'pointer';
    return (
        <Modal title="How to order with gestures" onClose={onClose} wide>
            <h2 style={{ fontSize: '1.5rem' }}>{pointer ? 'Point with your hand' : 'Order with hand gestures'}</h2>
            <p className="hint" style={{ margin: '6px 0 16px' }}>
                {pointer
                    ? 'Stand about an arm\'s length from the camera with your palm facing it. A cursor appears on the screen and follows your hand.'
                    : 'Hold your hand about an arm\'s length from the camera, palm facing it. Each gesture fires once; hold it to repeat.'}
            </p>
            <div className="legend">
                {pointer
                    ? POINTER_GUIDE.map((g) => (
                          <div key={g.title} className="legend__item">
                              <span className="legend__glyph" aria-hidden>
                                  {g.emoji}
                              </span>
                              <span className="legend__title">{g.title}</span>
                              <span className="legend__hint">{g.hint}</span>
                          </div>
                      ))
                    : GESTURES.map((g) => (
                          <div key={g.action} className="legend__item">
                              <span className="legend__glyph" aria-hidden>
                                  {g.emoji}
                              </span>
                              <span className="legend__title">
                                  {g.fingers === 0 ? 'Fist' : `${g.fingers} finger${g.fingers > 1 ? 's' : ''}`}: {g.title}
                              </span>
                              <span className="legend__hint">{g.hint}</span>
                          </div>
                      ))}
            </div>
            <p className="hint" style={{ marginTop: 14 }}>
                {pointer
                    ? 'Prefer finger counts instead of a cursor? Change the gesture style in Profile.'
                    : 'No camera? Press Alt + 0 to 5 on a keyboard to try each gesture. You can switch to the hand cursor in Profile.'}
            </p>
            <button type="button" className="btn btn--primary btn--block" style={{ marginTop: 16 }} data-gesture-confirm onClick={onClose}>
                Got it
            </button>
        </Modal>
    );
}
