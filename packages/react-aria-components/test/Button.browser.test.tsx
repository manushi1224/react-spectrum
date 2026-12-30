/*
 * Copyright 2026 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import {Button} from '../src/Button';
import {describe, expect, it, vi} from 'vitest';
import {Menu, MenuItem, MenuTrigger} from '../src/Menu';
import {Popover} from '../src/Popover';
import React from 'react';
import {render} from 'vitest-browser-react';
import {usePress} from 'react-aria/usePress';
import {userEvent} from 'vitest/browser';

describe('Button keyboard activation', () => {
  it.each(['button', 'submit', 'reset'] as const)(
    'should activate a %s button once per keyboard press',
    async type => {
      let onPress = vi.fn();
      let onClick = vi.fn();
      let onSubmit = vi.fn(e => e.preventDefault());
      let onReset = vi.fn();
      let {getByRole} = await render(
        <form onSubmit={onSubmit} onReset={onReset}>
          <Button type={type} onPress={onPress} onClick={onClick} autoFocus>
            Activate
          </Button>
        </form>
      );
      let button = getByRole('button');
      await expect.element(button).toHaveFocus();

      for (let [index, key] of [' ', ' ', '{Enter}'].entries()) {
        await userEvent.keyboard(key);
        expect(onPress).toHaveBeenCalledTimes(index + 1);
        expect(onClick).toHaveBeenCalledTimes(index + 1);
        expect(onPress).toHaveBeenLastCalledWith(
          expect.objectContaining({pointerType: 'keyboard'})
        );
        expect(onSubmit).toHaveBeenCalledTimes(type === 'submit' ? index + 1 : 0);
        expect(onReset).toHaveBeenCalledTimes(type === 'reset' ? index + 1 : 0);
      }

      await userEvent.click(button);
      expect(onPress).toHaveBeenCalledTimes(4);
      expect(onClick).toHaveBeenCalledTimes(4);
      (button.element() as HTMLButtonElement).click();
      expect(onPress).toHaveBeenCalledTimes(5);
      expect(onClick).toHaveBeenCalledTimes(5);
    }
  );

  it('should allow virtual activation after a canceled native keyboard click', async () => {
    let onPress = vi.fn();
    let onClick = vi.fn();
    let onSubmit = vi.fn(e => e.preventDefault());
    let {getByRole} = await render(
      <form onSubmit={onSubmit} onKeyUp={e => e.preventDefault()}>
        <Button type="submit" onPress={onPress} onClick={onClick} autoFocus>
          Activate
        </Button>
      </form>
    );
    let button = getByRole('button').element() as HTMLButtonElement;
    await expect.element(getByRole('button')).toHaveFocus();
    await userEvent.keyboard(' ');
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();

    button.click();
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(onClick).toHaveBeenCalledTimes(2);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('should allow virtual activation after a key press that moved focus to a native element', async () => {
    let onPress = vi.fn();
    let onClick = vi.fn();
    let linkRef = React.createRef<HTMLAnchorElement>();
    let {getByRole} = await render(
      <form onSubmit={e => e.preventDefault()}>
        <Button
          type="submit"
          onPressStart={e => {
            if (e.pointerType === 'keyboard') {
              // oxlint-disable-next-line rsp-rules/act-events-test
              linkRef.current!.focus();
            }
          }}
          onPress={onPress}
          onClick={onClick}
          autoFocus>
          Activate
        </Button>
        <a href="https://example.com" ref={linkRef}>
          Link
        </a>
        <input aria-label="Implicit submission" />
      </form>
    );
    await expect.element(getByRole('button')).toHaveFocus();

    // Space key down starts the press and moves focus, so key up lands on the link. The link
    // doesn't prevent the key up's default, but it never fires a click either.
    await userEvent.keyboard(' ');
    await expect.element(getByRole('link')).toHaveFocus();
    expect(onPress).not.toHaveBeenCalled();

    // Implicit submission dispatches a trusted click with no pointerType, like a screen reader.
    // Unlike label clicks, it does not inherit the pointerType of a preceding mouse click.
    await userEvent.click(getByRole('textbox'));
    await userEvent.keyboard('{Enter}');
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenLastCalledWith(expect.objectContaining({pointerType: 'virtual'}));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenLastCalledWith(
      expect.objectContaining({
        nativeEvent: expect.objectContaining({isTrusted: true, detail: 0, pointerType: ''})
      })
    );
  });
});

describe('Button label activation', () => {
  it('should press a button when clicking its associated <label htmlFor>', async () => {
    let onPress = vi.fn();
    let onClick = vi.fn();
    let {getByRole, getByText} = await render(
      <div>
        <label htmlFor="theme-button">Theme</label>
        <Button id="theme-button" onPress={onPress} onClick={onClick}>
          Light
        </Button>
      </div>
    );

    let button = getByRole('button');
    await userEvent.click(getByText('Theme'));
    await expect.element(button).toHaveFocus();
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
    let expectedPointerType = onClick.mock.calls[0][0].nativeEvent.pointerType || 'virtual';
    expect(onPress).toHaveBeenLastCalledWith(
      expect.objectContaining({pointerType: expectedPointerType})
    );
  });

  it('should open a menu when clicking a <label htmlFor> pointing at its trigger button', async () => {
    let {getByRole, getByText} = await render(
      <div>
        <label htmlFor="theme-menu">Theme</label>
        <MenuTrigger>
          <Button id="theme-menu">Light</Button>
          <Popover>
            <Menu>
              <MenuItem id="light">Light</MenuItem>
              <MenuItem id="dark">Dark</MenuItem>
            </Menu>
          </Popover>
        </MenuTrigger>
      </div>
    );

    await userEvent.click(getByText('Theme'));
    await expect.element(getByRole('menu')).toBeVisible();
  });

  it('should press a button once when clicking a wrapping <label> or the button itself', async () => {
    let onPress = vi.fn();
    let onClick = vi.fn();
    let {getByRole, getByText} = await render(
      // oxlint-disable-next-line jsx-a11y/label-has-associated-control
      <label>
        <span>Theme</span>
        <Button onPress={onPress} onClick={onClick}>
          Light
        </Button>
      </label>
    );

    let button = getByRole('button');
    await userEvent.click(getByText('Theme'));
    await expect.element(button).toHaveFocus();
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);

    await userEvent.click(button);
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('should not press a disabled button when clicking its <label htmlFor>', async () => {
    let onPress = vi.fn();
    let onClick = vi.fn();
    let {getByText} = await render(
      <div>
        <label htmlFor="disabled-button">Theme</label>
        <Button id="disabled-button" isDisabled onPress={onPress} onClick={onClick}>
          Light
        </Button>
      </div>
    );

    await userEvent.click(getByText('Theme'), {force: true});
    expect(onPress).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('should not fire onPress after shouldCancelOnPointerExit cancels a direct press on a labeled button', async () => {
    let onPress = vi.fn();
    function CancelableButton() {
      let ref = React.useRef<HTMLButtonElement>(null);
      let {pressProps} = usePress({onPress, shouldCancelOnPointerExit: true, ref});
      return (
        <div>
          <label htmlFor="cancelable-button">Theme</label>
          <button id="cancelable-button" ref={ref} {...pressProps}>
            Light
          </button>
        </div>
      );
    }

    let {getByRole, getByText} = await render(<CancelableButton />);
    let button = getByRole('button');
    let label = getByText('Theme');

    // Drag off the button to cancel via shouldCancelOnPointerExit, then back onto it and release.
    await userEvent.dragAndDrop(button, label);
    expect(onPress).not.toHaveBeenCalled();

    // Subsequently clicking the label still triggers onPress.
    await userEvent.click(label);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
