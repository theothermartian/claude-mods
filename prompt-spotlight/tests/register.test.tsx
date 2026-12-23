import { expect, test } from 'claude-code/testing'

const row = (text: string, kind: string) => ({
  plugin: 'prompt-spotlight',
  component: 'UserMessage',
  requestId: 'u1',
  surface: 'terminal',
  props: { text, origin: { kind }, isExpanded: false },
}) as never

test('a typed message shows its full text and no label', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const ui = await $.ui.mount(row('fix the tables\nplease', 'composer'))
  expect(await ui.find({ type: 'Text', text: /YOU/ })).toBe(undefined)
  expect((await ui.find({ type: 'Text', text: /fix the tables/ }))?.text).toBe('fix the tables\nplease')
  expect(await ui.find({ type: 'Text', text: /engine/ })).toBe(undefined)
  await ui.unmount()
})

test('a pasted image keeps the drawing beneath', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>{`engine ${(e.props as { text: string }).text}`}</Text>
  })
  const ui = await $.ui.mount(row('look [Image #1] here', 'composer'))
  expect((await ui.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine [Image #1]')
  await ui.unmount()
})

test('a notification is left to the engine', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const ui = await $.ui.mount(row('task done', 'task-notification'))
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()
})
