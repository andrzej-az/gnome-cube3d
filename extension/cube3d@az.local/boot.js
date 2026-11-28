// Assembles the extension from its modules. Every local module is imported here with the same
// "?v=" stamp, so a reload picks up all of them (GJS caches modules by URL; a plain static import
// between two local files would stay stale until the next login). Adding a module therefore only
// needs a line in MIXINS below.

// module file -> exported object whose members are copied onto CubeScene.prototype
const MIXINS = [['views.js', 'ViewsMixin'], ['decor.js', 'DecorMixin'],
  ['windows.js', 'WindowsMixin'], ['drag.js', 'DragMixin'], ['popups.js', 'PopupsMixin']];

export async function boot(ext, v) {
  const [cube, input, impl, ...mixins] = await Promise.all([
    import(`./cube.js${v}`), import(`./input.js${v}`), import(`./impl.js${v}`),
    ...MIXINS.map(([file]) => import(`./${file}${v}`)),
  ]);
  const {CubeScene} = cube;
  // copy getters and setters too, not only methods
  MIXINS.forEach(([, name], i) =>
    Object.defineProperties(CubeScene.prototype, Object.getOwnPropertyDescriptors(mixins[i][name])));
  return new impl.Cube3DImpl(ext, CubeScene, input.CubeInput);
}
