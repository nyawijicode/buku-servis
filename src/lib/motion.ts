import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Flip } from 'gsap/Flip';
import { Draggable } from 'gsap/Draggable';

gsap.registerPlugin(useGSAP, Flip, Draggable);
gsap.defaults({ duration: 0.24, ease: 'power2.out' });

export { gsap, useGSAP, Flip, Draggable };

export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
