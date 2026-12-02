export class Environment {
  private values = new Map<string, Value>();
  private functions = new Map<string, UserFunction>();

  constructor(private parent?: Environment) {}

  define(name: string, value: Value): void {
    this.values.set(name, value);
  }

  get(name: string): Value {
    if (this.values.has(name)) {
      return this.values.get(name)!;
    }

    if (this.parent) {
      return this.parent.get(name);
    }

    throw new Error(`Undefined variable: ${name}`);
  }

  has(name: string): boolean {
    return this.values.has(name);
  }

  assign(name: string, value: Value): void {
    if (this.values.has(name)) {
      this.values.set(name, value);
      return;
    }

    if (this.parent) {
      this.parent.assign(name, value);
      return;
    }

    throw new Error(`Undefined variable: ${name}`);
  }

  defineFunction(name: string, fn: UserFunction): void {
    this.functions.set(name, fn);
  }

  getFunction(name: string): UserFunction {
    if (this.functions.has(name)) {
      return this.functions.get(name)!;
    }

    if (this.parent) {
      return this.parent.getFunction(name);
    }

    throw new Error(`Undefined function: ${name}`);
  }
}
