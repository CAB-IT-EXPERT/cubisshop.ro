import { useEffect, useRef, type ComponentRef } from 'react';
import { Platform, type GestureResponderEvent, type View } from 'react-native';

type Clear = () => void;

// Native focus can stay on the input when a different Pressable is tapped.
// The field and its tools share the same touch boundary.
export function useFormattingTouches() {
  const active = useRef<Clear | null>(null);
  const inside = useRef<GestureResponderEvent['target'] | null>(null);
  return {
    enter(event: GestureResponderEvent, clear: Clear) {
      if (active.current !== clear) active.current?.();
      active.current = clear;
      inside.current = event.target;
    },
    leave(clear: Clear) {
      if (active.current === clear) active.current = null;
    },
    onTouchStart(event: GestureResponderEvent) {
      if (event.target !== inside.current) {
        active.current?.();
        active.current = null;
      }
      inside.current = null;
    },
  };
}

export type FormattingTouches = ReturnType<typeof useFormattingTouches>;

export function useFormattingGroup(touches: FormattingTouches, clear: Clear, controls?: string) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const latest = useRef({ touches, clear });
  latest.current = { touches, clear };
  const reset = useRef(() => latest.current.clear()).current;
  useEffect(() => {
    if (Platform.OS !== 'web') return () => latest.current.touches.leave(reset);
    const node = ref.current as unknown as HTMLElement;
    const outside = (e: Event) => {
      const target = e.target as Element;
      if (!node.contains(target) || (controls && !target.closest(controls))) reset();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') reset(); };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    node.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
      node.removeEventListener('keydown', onKey);
    };
  }, [reset, controls]);
  return {
    ref,
    onTouchStart: Platform.OS === 'web' ? undefined : (e: GestureResponderEvent) => touches.enter(e, reset),
  };
}
