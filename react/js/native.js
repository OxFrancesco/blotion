// The few things a script can't do alone, from js.c. Only Blotion's own code gets them: the bundle loads this file before the project's
// first one, and then nothing in reach of the project leads here. js.c checks every file name and address by itself all the same.
export const N = globalThis.__native;
// The page's own script comes first and still needs it to be there for the bundle.
if (globalThis.__web) delete globalThis.__native;
