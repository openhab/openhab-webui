/**
 * supports jsscripting
 */

import * as Blockly from 'blockly'
import { javascriptGenerator } from 'blockly/javascript'
import { statementToCode, valueToCode } from '@/assets/definitions/blockly/utils.js'

export default function (f7) {
  Blockly.Blocks['dicts_create_with'] = {
    /**
     * Block for creating a list with any number of elements of any type.
     * @this {Blockly.Block}
     */
    init: function () {
      this.setStyle('list_blocks')
      this.itemCount_ = 3
      this.updateShape_()
      this.setOutput(true, 'Dictionary')
      this.setMutator(new Blockly.icons.MutatorIcon(['dicts_create_with_item'], this))
      this.setHelpUrl(
        'https://www.openhab.org/docs/configuration/blockly/rules-blockly-standard-ext.html#dictionary-for-managing-key-value-pairs'
      )
      this.setTooltip('Create a key/value dictionary')
    },
    /**
     * Create XML to represent list inputs.
     * @return {!Element} XML storage element.
     * @this {Blockly.Block}
     */
    mutationToDom: function () {
      let container = Blockly.utils.xml.createElement('mutation')
      container.setAttribute('items', this.itemCount_)
      return container
    },
    /**
     * Parse XML to restore the list inputs.
     * @param {!Element} xmlElement XML storage element.
     * @this {Blockly.Block}
     */
    domToMutation: function (xmlElement) {
      this.itemCount_ = parseInt(xmlElement.getAttribute('items'), 10)
      this.updateShape_()
    },
    /**
     * Populate the mutator's dialog with this block's components.
     * @param {!Blockly.Workspace} workspace Mutator's workspace.
     * @return {!Blockly.Block} Root block in mutator.
     * @this {Blockly.Block}
     */
    decompose: function (workspace) {
      let containerBlock = workspace.newBlock('dicts_create_with_container')
      containerBlock.initSvg()
      let connection = containerBlock.getInput('STACK').connection
      for (let i = 0; i < this.itemCount_; i++) {
        let itemBlock = workspace.newBlock('dicts_create_with_item')
        itemBlock.initSvg()
        connection.connect(itemBlock.previousConnection)
        connection = itemBlock.nextConnection
      }
      return containerBlock
    },
    /**
     * Reconfigure this block based on the mutator dialog's components.
     * @param {!Blockly.Block} containerBlock Root block in mutator.
     * @this {Blockly.Block}
     */
    compose: function (containerBlock) {
      let itemBlock = containerBlock.getInputTargetBlock('STACK')
      // Count number of inputs.
      let connections = []
      while (itemBlock && !itemBlock.isInsertionMarker()) {
        connections.push(itemBlock.valueConnection_)
        itemBlock = itemBlock.nextConnection && itemBlock.nextConnection.targetBlock()
      }
      // Disconnect any children that don't belong.
      for (let i = 0; i < this.itemCount_; i++) {
        let input = this.getInput('ADD' + i)
        if (!input) continue
        let connection = input.connection.targetConnection
        if (connection && connections.indexOf(connection) === -1) {
          connection.disconnect()
        }
      }
      this.itemCount_ = connections.length
      this.updateShape_()
      // Reconnect any child blocks.
      for (let i = 0; i < this.itemCount_; i++) {
        Blockly.icons.MutatorIcon.reconnect(connections[i], this, 'ADD' + i)
      }
    },
    /**
     * Store pointers to any connected child blocks.
     * @param {!Blockly.Block} containerBlock Root block in mutator.
     * @this {Blockly.Block}
     */
    saveConnections: function (containerBlock) {
      let itemBlock = containerBlock.getInputTargetBlock('STACK')
      let i = 0
      while (itemBlock) {
        let input = this.getInput('ADD' + i)
        itemBlock.valueConnection_ = input && input.connection.targetConnection
        i++
        itemBlock = itemBlock.nextConnection && itemBlock.nextConnection.targetBlock()
      }
    },
    /**
     * Modify this block to have the correct number of inputs.
     * @private
     * @this {Blockly.Block}
     */
    updateShape_: function () {
      if (this.itemCount_ && this.getInput('EMPTY')) {
        this.removeInput('EMPTY')
      } else if (!this.itemCount_ && !this.getInput('EMPTY')) {
        this.appendDummyInput('EMPTY').appendField('create empty dictionary')
      }
      // Add new inputs.
      let i
      for (i = 0; i < this.itemCount_; i++) {
        if (!this.getInput('ADD' + i)) {
          let input = this.appendValueInput('ADD' + i).setAlign(Blockly.inputs.Align.RIGHT)
          if (i === 0) {
            input.appendField('dictionary of')
          }
          input.appendField(new Blockly.FieldTextInput('key' + i), 'KEY' + i)
        }
      }
      // Remove deleted inputs.
      while (this.getInput('ADD' + i)) {
        this.removeInput('ADD' + i)
        i++
      }
    }
  }

  Blockly.Blocks['dicts_create_with_container'] = {
    /**
     * Mutator block for list container.
     * @this {Blockly.Block}
     */
    init: function () {
      this.setStyle('list_blocks')
      this.appendDummyInput().appendField('key/values')
      this.appendStatementInput('STACK')
      this.setTooltip('Initialize a Dictionary')
      this.contextMenu = false
    }
  }

  Blockly.Blocks['dicts_create_with_item'] = {
    /**
     * Mutator block for adding items.
     * @this {Blockly.Block}
     */
    init: function () {
      this.setStyle('list_blocks')
      this.appendDummyInput().appendField('key')
      this.setPreviousStatement(true)
      this.setNextStatement(true)
      this.setTooltip('add a key/value to the dictionary')
      this.contextMenu = false
    }
  }

  javascriptGenerator.forBlock['dicts_create_with'] = function (block) {
    // Create an object with any number of elements of any type.
    let elements = new Array(block.itemCount_)
    for (let i = 0; i < block.itemCount_; i++) {
      elements[i] = "'" + block.getFieldValue('KEY' + i) + "': "
      elements[i] += valueToCode(block, 'ADD' + i, javascriptGenerator.ORDER_NONE) || 'null'
    }
    let code = '{' + elements.join(', ') + '}'
    return [code, javascriptGenerator.ORDER_ATOMIC]
  }

  /*
   * Allows retrieving parameters provided by a rule
   * Blockly part
   */
  Blockly.Blocks['dicts_get'] = {
    init: function () {
      this.setStyle('list_blocks')
      this.appendValueInput('key').appendField('get').setCheck('String')
      this.appendValueInput('varName').appendField('from dictionary').setCheck(['Dictionary', 'String'])
      this.setInputsInline(true)
      this.setOutput(true, 'String')
      this.setHelpUrl('https://www.openhab.org/docs/configuration/blockly/rules-blockly-standard-ext.html#get-value-of-key-from-dictionary')
      this.setTooltip('Retrieve a specified attribute from the context that could be set from a calling rule or script')
    }
  }

  /*
   * Allows retrieving parameters provided by a rule
   * Either a map can be directly used and an intermediate variable is created or a variable is directly provided
   * Code part
   */
  javascriptGenerator.forBlock['dicts_get'] = function (block) {
    const key = valueToCode(block, 'key', javascriptGenerator.ORDER_ATOMIC)
    // note: even though the dict can be directly used without a variable, we need to keep the variable name as "varName" for backwards compatibility
    const varName = dictToCode(block, 'varName')
    let code = `${varName}[${key}]`
    return [code, 0]
  }

  Blockly.Blocks['dicts_set'] = {
    init: function () {
      this.appendDummyInput().appendField('set')
      this.appendValueInput('key').setCheck(['String'])
      this.appendValueInput('value').appendField('to value')
      this.appendValueInput('dictionary').appendField('with dictionary').setCheck('String')

      this.setColour('%{BKY_LISTS_HUE}')
      this.setInputsInline(true)
      this.setPreviousStatement(true, null)
      this.setNextStatement(true, null)
      this.setTooltip("updates the key's value in the dictionary provided via the named variable.")
      this.setHelpUrl(
        'https://www.openhab.org/docs/configuration/blockly/https://www.openhab.org/docs/configuration/blockly/rules-blockly-standard-ext.html#set-value-of-key-of-dictionary'
      )
    }
  }

  javascriptGenerator.forBlock['dicts_set'] = function (block) {
    const dict = dictToCode(block, 'dictionary')
    const key = valueToCode(block, 'key', javascriptGenerator.ORDER_ATOMIC)
    if (dict === '' || key === "''") {
      throw new Error('dictionary and key name need to be provided')
    }
    const value = valueToCode(block, 'value', javascriptGenerator.ORDER_ATOMIC).replace(/'/g, '')
    let code = `${dict}[${key}] = '${value}';\n`
    return code
  }

  /*
   * creates a loop for dictionaries
   *
   * Block type definition
   */
  Blockly.Blocks['dicts_for'] = {
    init: function () {
      this.appendDummyInput().appendField('foreach')
      this.appendDummyInput().appendField(new Blockly.FieldVariable('dictValue'), 'loopVar').appendField('in map')
      this.appendValueInput('dict')
        // allow Dictionary or Variable (type=null)
        // in case of a variable we need to trust that it is a Dictionary
        .setCheck(['Dictionary', null])

      this.setInputsInline(true)
      this.setColour('%{BKY_LOOPS_HUE}')
      this.appendStatementInput('dictForCode').setCheck(null)
      this.setPreviousStatement(true, null)
      this.setNextStatement(true, null)
      this.setTooltip('Create a named timer')
      this.setHelpUrl(
        'https://www.openhab.org/docs/configuration/blockly/rules-blockly-timers-and-delays.html#after-period-of-time-do-with-timer'
      )
    }
  }

  /*
   * creates a loop for dictionaries
   * Code part
   */
  javascriptGenerator.forBlock['dicts_for'] = function (block) {
    const loopVar = block.getField('loopVar').getVariable().name
    const dict = valueToCode(block, 'dict', javascriptGenerator.ORDER_ATOMIC)
    const dictForCode = statementToCode(block, 'dictForCode')

    const dictCheck = block.getInput('dict').connection.targetBlock().outputConnection.getCheck()
    const dictType = dictCheck ? block.getInput('dict').connection.targetBlock().outputConnection.getCheck()[0] : ''

    let code = ''
    let dictVar

    if (dictType === 'Dictionary') {
      // Dictionary used directly, so we create an intermediate var
      dictVar = addDict()
      code += `${dictVar}=${dict};\n`
    } else {
      dictVar = dict
    }

    code += `for (var ${loopVar}Key in ${dictVar}) {\n`
    code += `  ${loopVar} = ${dictVar}[${loopVar}Key];\n`
    code += dictForCode
    code += '}\n'
    return code
  }
}

/**
 * Generates the code for an input that provides a dictionary.
 * The dictionary inputs accept a text block holding the name of the variable that contains the dictionary,
 * which is turned into a reference to that variable by removing the quotes.
 * Code of all other blocks (e.g. variables, dictionaries or nested "get from dictionary" blocks) is used as is,
 * as removing quotes from it would break string literals inside, e.g. keys of nested dictionary access.
 *
 * @param {Blockly.Block} block the block to generate the code for
 * @param {string} inputName the name of the input providing the dictionary
 * @returns {string} the generated code
 */
function dictToCode(block, inputName) {
  const code = valueToCode(block, inputName, javascriptGenerator.ORDER_ATOMIC)
  const targetBlock = block.getInputTargetBlock(inputName)
  return targetBlock?.type === 'text' ? code.replace(/'/g, '') : code
}

function addDict() {
  return javascriptGenerator.provideFunction_('dictionary', ['var ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + ';'])
}
