import { act, render } from '@testing-library/react';
import HandCursor, { activate, POINTER_EVENT } from '../components/HandCursor';

function send(detail: unknown) {
    act(() => {
        window.dispatchEvent(new CustomEvent(POINTER_EVENT, { detail }));
    });
}

describe('HandCursor', () => {
    const realFromPoint = document.elementFromPoint;
    afterEach(() => {
        document.elementFromPoint = realFromPoint;
        document.body.innerHTML = '';
    });

    it('clicks the control under a fist click', () => {
        const onClick = jest.fn();
        const button = document.createElement('button');
        button.textContent = 'Add';
        button.addEventListener('click', onClick);
        document.body.appendChild(button);
        document.elementFromPoint = jest.fn(() => button);

        render(<HandCursor active />);
        send({ kind: 'click', x: 0.5, y: 0.5 });
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('ignores controls outside an open dialog and disabled controls', () => {
        const outside = document.createElement('button');
        const onOutside = jest.fn();
        outside.addEventListener('click', onOutside);
        const dialog = document.createElement('div');
        dialog.setAttribute('role', 'dialog');
        document.body.append(outside, dialog);
        document.elementFromPoint = jest.fn(() => outside);

        render(<HandCursor active />);
        send({ kind: 'click', x: 0.1, y: 0.1 });
        expect(onOutside).not.toHaveBeenCalled();

        dialog.remove();
        outside.disabled = true;
        send({ kind: 'click', x: 0.1, y: 0.1 });
        expect(onOutside).not.toHaveBeenCalled();
    });

    it('focuses text fields instead of clicking them', () => {
        const input = document.createElement('input');
        document.body.appendChild(input);
        activate(input);
        expect(document.activeElement).toBe(input);
    });

    it('renders nothing when inactive', () => {
        const { container } = render(<HandCursor active={false} />);
        expect(container.firstChild).toBeNull();
    });
});
