export type DestinationKind = 'link'|'mail'|'tel'|'whatsapp';
export interface Destination {label:string;icon:string;placeholder:string;title:string;hint:string;error:string;action:string}
export const destinations:Record<DestinationKind,Destination>;
export const shortcuts:[string,string][];
export function describe(button:HeroButton):Destination & {kind:DestinationKind;url:string;value:string;status:string};
export function switchKind(button:HeroButton,kind:DestinationKind):HeroButton;
export function normalizeDestination(raw:string,kind?:DestinationKind):string;
export interface HeroButton { kind?:DestinationKind; label: string; url: string; icon?: string; iconPosition?: 'start'|'end' }
export type TextField = 'title'|'description';
export type TextFormat = { color?:string; size?:number };
export type TextStyles = Partial<Record<TextField,Array<TextFormat & {start:number;end:number}>>>;
export type Transition = {type:'none'|'fade'|'slide'|'vertical'|'wipe'|'zoom';durationMs:number};
export const transitions: [Transition['type'],string,string][];
export function seconds(ms:number): string;
export function withSlides(state:Hero,slides:HeroSlide[]):Hero;
export const colors:string[];
export function styleAt(copy:HeroCopy,field:TextField,offset:number):TextFormat;
export function formatText(copy:HeroCopy,field:TextField,start:number,end:number,patch:TextFormat):TextStyles;
export function observeTextSelection(input:HTMLInputElement|HTMLTextAreaElement,sync:()=>void):()=>void;
export interface HeroCopy { styles?:TextStyles; title: string; description: string; buttons: HeroButton[] }
export interface HeroSlide { mobileLayout?:'above'|'overlay'; image: string; copy: HeroCopy | null; draft?: HeroCopy }
export interface HeroEffects { scroll: 'none' | 'parallax' | 'fixed'; intensity: number; enter: 'none' | 'zoom-in' | 'zoom-out'; duration: number }
export interface Hero { version: string; autoplay: boolean; interval: number; transition:Transition; effects: HeroEffects; common: HeroCopy; slides: HeroSlide[] }
export const endpoint: string;
export const defaults: string;
export const photoGuide: Readonly<{ recommended: string; minimum: string; resolution: string; formats: string; size: string }>;
export function url(image: string): string;
export function validLink(link: string): boolean;
export function photoError(width: number, height: number, size: number): string;
export function check(config: unknown): Hero;
export function copyFor(state: Hero, index: number): HeroCopy;
export function editCopy(state: Hero, index: number, changes: Partial<HeroCopy>): Hero;
export function editSlide(state: Hero, index: number, fields: Partial<HeroSlide>): Hero;
export function personalize(state: Hero, index: number, custom: boolean): Hero;
export function move(state: Hero, from: number, to: number): Hero;
export function problem(state: Hero): string;
export function save(state: Hero, request: (data: object) => Promise<unknown>): Promise<Hero>;

export const devices: [string, number, number][];
export function dimensions(width: string, height: string): boolean;
export interface IconOption { id: string; label: string; svg: string }
export function iconOptions(query?: string): IconOption[];
export function buttonIcon(id?: string): IconOption;
export function draftMessage(state: Hero, index: number, inline: boolean, testTransition?:boolean): object;

export const motionOptions: { [K in 'scroll' | 'enter']: [HeroEffects[K], string, string][] };

export function effectArt(group:'scroll'|'enter',id: HeroEffects['scroll'|'enter']): string;

export function transitionArt(type:Transition['type']):string;

export function mobileLayout(slide:HeroSlide): 'above'|'overlay';

export function parseSeconds(value:string):number;
export function editDestination(button:HeroButton,value:string):HeroButton;
