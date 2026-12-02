export const ctx: Partial<Record<Trigger, ObjectValue>> = {
  OnLoad: {},
  AfterRoll: {
    roll: {
      total: 1,
      rolled: 1,
      diceGroups: [
        {
          dice: {
            amount: 1,
            type: 20,
            mod: 0
          },
          rolls: [
            { type: 20, rolled: 1 }
          ],
          mod: 0,
          rolled: 1,
          total: 1
        }
      ]
    }
  }
};
