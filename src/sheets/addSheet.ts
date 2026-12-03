/**
 * The Add menu behind the + button: four clear things to do, each one tap. It replaces dropping people straight into a chat.
 * Camera and file picking start from here, so the user sees the camera first, not a text box.
 */
import { haptics } from '../core/haptics';
import { el } from '../core/util';
import { openSummarySheet } from '../screens/aiSummary';
import type { IconName } from '../ui/icons';
import { icon } from '../ui/icons';
import { makeSheet } from '../ui/sheet';
import { openChat } from './chatSheet';
import type { ChatStart } from './chatSheet';

export function openAdd() {
  const s = makeSheet('Add');
  const grid = el('div', 'add-grid');
  const tile = (ic: IconName, title: string, sub: string, run: () => void, cls = '') => {
    const b = el('button', `add-tile ${cls}`);
    b.type = 'button';
    b.append(icon(ic), el('b', undefined, title), el('span', undefined, sub));
    b.addEventListener('click', () => {
      haptics.tap();
      s.close();
      run();
    });
    grid.append(b);
  };
  const chat = (start: ChatStart) => () => openChat(start);
  tile('camera', 'Photo of a meal', 'Take a picture, get calories', chat('meal'));
  tile('file', 'Prescription or report', 'Read a photo or PDF', chat('doc'));
  tile('chat', 'Type or ask', 'Meals, medicines, injuries', chat('type'));
  tile('sparkles', 'AI summary', 'How today is going', openSummarySheet, 'ai');
  s.body.append(grid, el('p', 'sub add-note', 'Photos are made small on your phone before they are sent, so they use few tokens.'));
  s.open();
}
