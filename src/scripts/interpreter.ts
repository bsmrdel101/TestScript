import { Environment } from "./environment";


class ExitSignal extends Error {}
class ReturnSignal extends Error {
  constructor(public value: Value) {
    super();
  }
}

type MemberReference =
  | { object: ObjectValue; property: string }
  | { object: Value[]; property: number };


export class Interpreter {
  private environment = new Environment();

  execute(program: Program): void {
    this.environment = new Environment();
    this.registerFunctions(program.statements);

    try {
      for (const statement of program.statements) {
        this.executeStatement(statement);
      }

      const onLoad = program.events.get('OnLoad');

      if (onLoad) {
        this.executeBlock(onLoad.body);
      }
    } catch (error) {
      if (!(error instanceof ExitSignal)) {
        throw error;
      }
    } finally {
      this.environment = new Environment();
    }
  }

  trigger(program: Program, trigger: Trigger, ctx: ObjectValue): void {
    this.environment = new Environment();
    this.registerFunctions(program.statements);

    try {
      const event = program.events.get(trigger);

      if (!event) {
        return;
      }

      this.environment.define(event.parameter, ctx);
      this.executeBlock(event.body);
    } catch (error) {
      if (!(error instanceof ExitSignal)) {
        throw error;
      }
    } finally {
      this.environment = new Environment();
    }
  }

  private registerFunctions(statements: Statement[]): void {
    for (const statement of statements) {
      if (statement.type === 'Function') {
        this.environment.defineFunction(statement.name, {
          declaration: statement,
          closure: this.environment
        });
      }
    }
  }

  private executeStatement(statement: Statement): void {
    switch (statement.type) {
      case 'Var':
        this.executeVariable(statement);
        break;
      case 'Print':
        this.executePrint(statement);
        break;
      case 'If':
        this.executeIf(statement);
        break;
      case 'While':
        this.executeWhile(statement);
        break;
      case 'For':
        this.executeFor(statement);
        break;
      case 'Assignment':
        this.executeAssignment(statement);
        break;
      case 'Increment':
        this.executeIncrement(statement);
        break;
      case 'Function':
        this.environment.defineFunction(statement.name, {
          declaration: statement,
          closure: this.environment
        });
        break;
      case 'Return':
        throw new ReturnSignal(
          statement.value ? this.evaluate(statement.value) : null
        );
      case 'Exit':
        this.executeExit(statement);
        break;
    }
  }

  private executeVariable(statement: VariableDeclaration): void {
    if (this.environment.has(statement.name)) {
      throw new Error(`Variable "${statement.name}" is already declared`);
    }

    const value = this.evaluate(statement.value);
    this.environment.define(statement.name, value);
  }

  private executePrint(statement: PrintStatement): void {
    console.log(this.evaluate(statement.value));
  }

  private executeIf(statement: IfStatement): void {
    if (this.boolean(this.evaluate(statement.conditional))) {
      this.executeBlock(statement.body);
      return;
    }

    if (statement.elseBody) {
      this.executeBlock(statement.elseBody);
    }
  }

  private executeWhile(statement: WhileStatement): void {
    while (this.boolean(this.evaluate(statement.conditional))) {
      this.executeBlock(statement.body);
    }
  }

  private executeFor(statement: ForStatement): void {
    const previousEnvironment = this.environment;
    this.environment = new Environment(previousEnvironment);

    try {
      if (statement.initializer) {
        this.executeStatement(statement.initializer);
      }

      while (!statement.conditional || this.boolean(this.evaluate(statement.conditional))) {
        this.executeBlock(statement.body);

        if (statement.increment) {
          this.executeStatement(statement.increment);
        }
      }
    } finally {
      this.environment = previousEnvironment;
    }
  }

  private executeBlock(statements: Statement[]): void {
    const previousEnvironment = this.environment;
    this.environment = new Environment(previousEnvironment);

    try {
      for (const statement of statements) {
        this.executeStatement(statement);
      }
    } finally {
      this.environment = previousEnvironment;
    }
  }

  private executeAssignment(statement: AssignmentStatement): void {
    if (statement.target.type === 'Variable') {
      const current = this.environment.get(statement.target.name);
      const value = this.evaluate(statement.value);
      this.environment.assign(
        statement.target.name,
        this.applyAssignment(statement.operator, current, value)
      );
      return;
    }

    const reference = this.memberReference(statement.target);
    const current = this.readMember(reference);
    const value = this.evaluate(statement.value);
    this.writeMember(
      reference,
      this.applyAssignment(statement.operator, current, value)
    );
  }

  private applyAssignment(operator: AssignmentOperator, current: Value, value: Value): Value {
    switch (operator) {
      case '=':
        return value;
      case '+=':
        return this.numeric(current) + this.numeric(value);
      case '-=':
        return this.numeric(current) - this.numeric(value);
      case '*=':
        return this.numeric(current) * this.numeric(value);
      case '/=':
        return this.numeric(current) / this.numeric(value);
    }
  }

  private executeIncrement(statement: IncrementStatement): void {
    const current = this.numeric(this.environment.get(statement.name));

    this.environment.assign(
      statement.name,
      statement.operator === '++' ? current + 1 : current - 1
    );
  }

  private executeExit(_: ExitStatement): void {
    throw new ExitSignal();
  }

  private evaluate(expression: Expression): Value {
    switch (expression.type) {
      case 'Literal':
        return expression.value;
      case 'Variable':
        return this.environment.get(expression.name);
      case 'BinaryExpression':
        return this.evaluateBinary(expression);
      case 'UnaryExpression':
        return this.evaluateUnary(expression);
      case 'ComparisonExpression':
        return this.evaluateComparison(expression);
      case 'LogicalExpression':
        return this.evaluateLogical(expression);
      case 'MemberExpression':
        return this.evaluateMember(expression);
      case 'ObjectLiteral':
        return this.evaluateObjectLiteral(expression);
      case 'CallExpression':
        return this.evaluateCall(expression);
    }
  }

  private evaluateBinary(expression: BinaryExpression): number {
    const left = this.numeric(this.evaluate(expression.left));
    const right = this.numeric(this.evaluate(expression.right));

    switch (expression.operator) {
      case '+':
        return left + right;
      case '-':
        return left - right;
      case '*':
        return left * right;
      case '/':
        return left / right;
      case '%':
        return left % right;
    }
  }

  private evaluateUnary(expression: UnaryExpression): Value {
    const value = this.evaluate(expression.operand);

    switch (expression.operator) {
      case '!':
        return !this.boolean(value);
      case '-':
        return -this.numeric(value);
    }
  }

  private evaluateComparison(expression: ComparisonExpression): boolean {
    const left = this.evaluate(expression.left);
    const right = this.evaluate(expression.right);

    switch (expression.operator) {
      case '==':
        return left === right;
      case '!=':
        return left !== right;
      case '<':
        return this.numeric(left) < this.numeric(right);
      case '>':
        return this.numeric(left) > this.numeric(right);
      case '<=':
        return this.numeric(left) <= this.numeric(right);
      case '>=':
        return this.numeric(left) >= this.numeric(right);
    }
  }

  private evaluateLogical(expression: LogicalExpression): boolean {
    const left = this.boolean(this.evaluate(expression.left));

    if (expression.operator === '&&') {
      if (!left) return false;
      return this.boolean(this.evaluate(expression.right));
    }

    if (left) return true;
    return this.boolean(this.evaluate(expression.right));
  }

  private evaluateMember(expression: MemberExpression): Value {
    return this.readMember(this.memberReference(expression));
  }

  private evaluateObjectLiteral(expression: ObjectLiteralExpression): ObjectValue {
    const object: ObjectValue = Object.create(null);

    for (const property of expression.properties) {
      object[property.key] = this.evaluate(property.value);
    }

    return object;
  }

  private memberReference(expression: MemberExpression): MemberReference {
    const object = this.evaluate(expression.object);
    const property = this.evaluate(expression.property);

    if (object === null || typeof object !== 'object') {
      throw new Error(`Cannot access property on ${typeof object}`);
    }

    if (Array.isArray(object)) {
      if (typeof property !== 'number' || !Number.isInteger(property) || property < 0) {
        throw new Error(`Invalid array index: ${property}`);
      }

      return { object, property };
    }

    if (typeof property !== 'string') {
      throw new Error(`Object properties must be strings, got ${typeof property}`);
    }

    return { object, property };
  }

  private readMember(reference: MemberReference): Value {
    if (Array.isArray(reference.object)) {
      if (typeof reference.property !== 'number') {
        throw new Error('Array properties must be numeric');
      }

      return reference.object[reference.property] ?? null;
    }

    if (typeof reference.property !== 'string') {
      throw new Error('Object properties must be strings');
    }

    return reference.object[reference.property] ?? null;
  }

  private writeMember(reference: MemberReference, value: Value): void {
    if (Array.isArray(reference.object)) {
      if (typeof reference.property !== 'number') {
        throw new Error('Array properties must be numeric');
      }

      reference.object[reference.property] = value;
      return;
    }

    if (typeof reference.property !== 'string') {
      throw new Error('Object properties must be strings');
    }

    reference.object[reference.property] = value;
  }

  private evaluateCall(expression: CallExpression): Value {
    if (expression.callee.type !== 'Variable') {
      throw new Error('Only named function calls are supported');
    }

    const fn = this.environment.getFunction(expression.callee.name);
    const declaration = fn.declaration;

    if (expression.arguments.length !== declaration.parameters.length) {
      throw new Error(`Function '${declaration.name}' expects ${declaration.parameters.length} arguments, received ${expression.arguments.length}`);
    }

    const args = expression.arguments.map((argument) => this.evaluate(argument));
    const previousEnvironment = this.environment;
    this.environment = new Environment(fn.closure);

    try {
      declaration.parameters.forEach((parameter, index) => {
        this.environment.define(parameter, args[index]);
      });

      try {
        for (const statement of declaration.body) {
          this.executeStatement(statement);
        }
      } catch (error) {
        if (error instanceof ReturnSignal) {
          return error.value;
        }
        throw error;
      }

      return null;
    } finally {
      this.environment = previousEnvironment;
    }
  }

  private numeric(value: Value): number {
    if (typeof value !== 'number') {
      throw new Error(`Expected number, got ${typeof value}`);
    }
    return value;
  }

  private boolean(value: Value): boolean {
    if (typeof value !== 'boolean') {
      throw new Error(`Expected boolean, got ${typeof value}`);
    }
    return value;
  }
}
