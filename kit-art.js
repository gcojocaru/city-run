// One set of outlines for the collection buttons, kit illustrations and 3D
// fabric. All marks use a 100 × 60 box with some room around shorter marks.
const marks = {
  nike:'M17 10 C5 41 24 38 41 33 L100 14 L28 47 C12 54 1 51 1 40 Q1 28 17 10 Z',
  adidas:'M4 45 L21 35 L34 58 H12 Z M24 28 L41 18 L64 58 H42 Z M45 11 L62 1 L95 58 H72 Z',
  asics:'M24 2 C56 -3 96 6 91 24 C87 41 54 58 28 58 C3 58 4 43 22 31 C35 22 53 20 60 26 '+
    'C66 31 60 40 52 45 C86 28 81 6 24 2 Z M28 50 C40 50 56 38 53 32 C49 25 27 35 23 44 Q20 50 28 50 Z',
  nb:'M18 5 H46 L49 31 L64 5 H78 L48 55 H36 L33 29 L18 55 H3 L8 47 H20 L10 44 L13 39 H25 L15 36 L18 31 H29 '+
    'L20 28 L23 23 H34 L25 20 L28 15 H38 L13 12 Z M81 5 H87 C105 5 102 23 89 29 C101 38 86 55 72 55 H51 Z '+
    'M80 16 L75 24 H80 C88 24 91 16 84 16 Z M69 34 L63 44 H72 C82 44 84 34 77 34 Z'
};

export function markSvg(brand,ink,x,y,width) {
  if (!Object.hasOwn(marks,brand)) return '';
  return '<path transform="translate('+x+' '+y+') scale('+width/100+') translate(-50 -30)" fill="'+ink+
    '" fill-rule="evenodd" d="'+marks[brand]+'"/>';
}

// Width and height compensate for the stretch of each surface's UV map.
export function paintMark(ctx,brand,ink,x,y,width,height) {
  if (!Object.hasOwn(marks,brand)) return;
  ctx.save();
  ctx.translate(x,y); ctx.scale(width/100,height/60); ctx.translate(-50,-30);
  ctx.fillStyle = ink;
  ctx.fill(new Path2D(marks[brand]),'evenodd');
  ctx.restore();
}
