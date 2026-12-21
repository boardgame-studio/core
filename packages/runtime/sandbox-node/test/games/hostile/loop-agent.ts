// An agents module that thinks forever.
export const looping = {
  chooseCommand(): never {
    for (;;) {
      // Never returns.
    }
  },
};
