import { definePlugin, type ESTree } from "@oxlint/plugins"

type Fn = ESTree.Function | ESTree.ArrowFunctionExpression

const message =
  "This function only forwards its arguments: one more name to learn, and nothing hidden behind it. Call the inner function directly, or give this one real work."

/**
 * Whether the whole body is one function call with the function's own parameters, in order.
 * A method call such as `this.byId.get(id)` does not count: it hides the data structure.
 */
function isPassThrough({ params, body }: Fn): boolean {
  let result: ESTree.Node | null | undefined = body
  if (result?.type === "BlockStatement") {
    const [statement, ...rest] = result.body
    if (rest.length > 0) return false
    if (statement?.type === "ReturnStatement") result = statement.argument
    else result = statement?.type === "ExpressionStatement" ? statement.expression : null
  }
  if (result?.type === "AwaitExpression") result = result.argument
  if (result?.type !== "CallExpression" || result.callee.type !== "Identifier") return false

  const args = result.arguments
  return (
    params.length > 0 &&
    params.length === args.length &&
    params.every((param, index) => {
      const arg = args[index]
      return param.type === "Identifier" && arg?.type === "Identifier" && arg.name === param.name
    })
  )
}

/** Rules from A Philosophy of Software Design that no built-in rule covers. */
export default definePlugin({
  meta: { name: "design" },
  rules: {
    "no-pass-through": {
      create: (context) => ({
        FunctionDeclaration(node) {
          if (node.id && isPassThrough(node)) context.report({ node: node.id, message })
        },
        MethodDefinition(node) {
          if (isPassThrough(node.value)) context.report({ node: node.key, message })
        },
        VariableDeclarator({ id, init }) {
          const isFunction =
            init?.type === "ArrowFunctionExpression" || init?.type === "FunctionExpression"
          if (isFunction && isPassThrough(init)) context.report({ node: id, message })
        },
      }),
    },
  },
})
