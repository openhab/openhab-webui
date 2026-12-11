/*
 * These blocks allow to run scripts from the current rule. There are two types of scripts which are supported by different blocks
 *  - Script Files that are stored on the openHAB server in the "$OPENHAB_CONF/scripts" folder
 *  - Scripts that have been provided via the openHAB UI
 * Additionally there is a block that allows transformations based on the Map-File functionality, regular-expressions and applying JSON-paths
 * supports jsscripting
 */
import * as Blockly from 'blockly'
import { javascriptGenerator } from 'blockly/javascript'
import { blockGetCheckedInputType, valueToCode } from '@/assets/definitions/blockly/utils.js'
import { registerFieldMultilineInput, FieldMultilineInput } from '@blockly/field-multilineinput'
import { showAlertDialog } from '@/js/dialog-promises.ts'

export default function defineOHBlocks_Scripts(f7, transformationServices) {
  /*
   * Calls a script that is provided in openHABs scripts folder
   * Blockly part
   */
  Blockly.Blocks['oh_callscriptfile'] = {
    init: function () {
      this.appendValueInput('scriptfile').setCheck('String').appendField('call script file')
      this.setInputsInline(true)
      this.setPreviousStatement(true, null)
      this.setNextStatement(true, null)
      this.setColour(0)
      this.setTooltip('Calls a script file which must be located in the $OPENHAB_CONF/scripts folder')
      this.setHelpUrl('https://www.openhab.org/docs/configuration/blockly/rules-blockly-run-and-process.html#call-script-file')
    }
  }

  /*
   * Calls a script that is provided in openHABs scripts folder
   * Code part
   */
  javascriptGenerator.forBlock['oh_callscriptfile'] = function (block) {
    const scriptfile = valueToCode(block, 'scriptfile', javascriptGenerator.ORDER_ATOMIC)
    return `actions.ScriptExecution.callScript(${scriptfile});\n`
  }

  /*
   * Calls a script that has been provided via the UI.
   * Parameters can be provided with the special parameter block oh_scriptparam
   * Blockly part
   */
  Blockly.Blocks['oh_runrule'] = {
    init: function () {
      this.appendValueInput('ruleUID').setCheck('String').appendField('run rule or script')
      this.appendValueInput('parameters').appendField('with context').setCheck('Dictionary')
      this.setInputsInline(false)
      this.setPreviousStatement(true, null)
      this.setNextStatement(true, null)
      this.setColour(0)
      this.setTooltip('Run a rule or script with a certain UID, and optional parameters')
      this.setHelpUrl(
        'https://www.openhab.org/docs/configuration/blockly/rules-blockly-run-and-process.html#run-rule-or-script-created-in-ui'
      )
    }
  }

  /*
   * Calls a script that has been provided via the UI.
   * Parameters can be provided with the special parameter block oh_scriptparam
   * Code part
   */
  javascriptGenerator.forBlock['oh_runrule'] = function (block) {
    const ruleUID = valueToCode(block, 'ruleUID', javascriptGenerator.ORDER_ATOMIC)
    const scriptParameters = valueToCode(block, 'parameters', javascriptGenerator.ORDER_ATOMIC)
    return `rules.runRule(${ruleUID}, ${scriptParameters});\n`
  }

  /*
   * Runs the rule with the specified UID, synchronously or asynchronously.
   * Parameters can be provided with the special parameter block oh_scriptparam
   * Blockly part
   */
  Blockly.Blocks['oh_runrule_v2'] = {
    init: function () {
      const dropdown = new Blockly.FieldDropdown(
        [
          ['asynchronously', 'ASYNC'],
          ['synchronously', 'SYNC']
        ],
        this.validate.bind(this)
      )

      this.appendValueInput('ruleUID').setCheck('String').appendField('run rule or script').appendField(dropdown, 'MODE')
      this.appendValueInput('parameters').appendField('with context').setCheck('Dictionary')
      this.setInputsInline(false)

      // Set the default
      this.setPreviousStatement(true, null)
      this.setNextStatement(true, null)

      this.setColour(0)
      this.setTooltip('Run a rule or script with a certain UID, and optional parameters. To retrieve the result, use synchronous mode.')
      this.setHelpUrl(
        'https://www.openhab.org/docs/configuration/blockly/rules-blockly-run-and-process.html#run-rule-or-script-created-in-ui'
      )
    },

    validate: function (newValue) {
      if (newValue === 'SYNC') {
        try {
          this.setPreviousStatement(false)
        } catch (e) {
          showAlertDialog('Disconnect the block before changing it to synchronous mode.', 'Change Rejected')
          return false
        }
      }
      this.updateShape(newValue === 'SYNC')
    },

    /*
     * The block shape depends on the MODE field (statement for async, value for sync).
     * Serialize the mode as extra state, so the shape is restored before connections are made.
     */
    mutationToDom: function () {
      const container = Blockly.utils.xml.createElement('mutation')
      container.setAttribute('mode', this.getFieldValue('MODE'))
      return container
    },

    domToMutation: function (xmlElement) {
      this.updateShape(xmlElement.getAttribute('mode') === 'SYNC')
    },

    saveExtraState: function () {
      return { mode: this.getFieldValue('MODE') }
    },

    loadExtraState: function (state) {
      this.updateShape(state?.mode === 'SYNC')
    },

    updateShape: function (sync) {
      if (sync) {
        this.setPreviousStatement(false)
        this.setNextStatement(false)
        this.setOutput(true, 'Dictionary')
      } else {
        this.setOutput(false)
        this.setPreviousStatement(true, null)
        this.setNextStatement(true, null)
      }
    }
  }

  /*
   * Runs the rule with the specified UID, synchronously or asynchronously.
   * Parameters can be provided with the special parameter block oh_scriptparam
   * Code part
   */
  javascriptGenerator.forBlock['oh_runrule_v2'] = function (block) {
    const ruleUID = javascriptGenerator.valueToCode(block, 'ruleUID', javascriptGenerator.ORDER_ATOMIC)
    const scriptParameters = javascriptGenerator.valueToCode(block, 'parameters', javascriptGenerator.ORDER_ATOMIC) || 'null'

    if (block.getFieldValue('MODE') === 'SYNC') {
      const code = `rules.runRule(${ruleUID}, ${scriptParameters})`
      return [code, javascriptGenerator.ORDER_NONE]
    } else {
      return `rules.runAsync(${ruleUID}, ${scriptParameters});\n`
    }
  }

  /*
   * Recursively convert any value, array or object to use Java types. Functions are not supported.
   * Blockly part
   */
  Blockly.Blocks['oh_javaify'] = {
    init: function () {
      this.appendValueInput('INPUT_VALUE').appendField('javaify')
      this.setOutput(true, null)
      this.setColour(280)
      this.setTooltip('Recursively convert any value, array or object to use Java types. Functions are not supported.')
      this.setHelpUrl('https://www.openhab.org/addons/automation/jsscripting/#utils-javaify-val')
    }
  }

  /*
   * Recursively convert any value, array or object to use Java types. Functions are not supported.
   * Code part
   */
  javascriptGenerator.forBlock['oh_javaify'] = function (block) {
    const inputValue = javascriptGenerator.valueToCode(block, 'INPUT_VALUE', javascriptGenerator.ORDER_NONE) || 'null'
    const code = `utils.javaify(${inputValue})`
    return [code, javascriptGenerator.ORDER_NONE]
  }

  /*
   * Recursively convert Java Lists, Sets, and Maps and their entries/values to their JS counterparts.
   * Blockly part
   */
  Blockly.Blocks['oh_jsify'] = {
    init: function () {
      this.appendValueInput('INPUT_VALUE').appendField('jsify')
      this.setOutput(true, null)
      this.setColour(300)
      this.setTooltip('Recursively convert Java Lists, Sets, and Maps and their entries/values to their JS counterparts.')
      this.setHelpUrl('https://www.openhab.org/addons/automation/jsscripting/#utils-jsify-val')
    }
  }

  /*
   * Recursively convert Java Lists, Sets, and Maps and their entries/values to their JS counterparts.
   * Code part
   */
  javascriptGenerator.forBlock['oh_jsify'] = function (block) {
    const inputValue = javascriptGenerator.valueToCode(block, 'INPUT_VALUE', javascriptGenerator.ORDER_NONE) || 'null'
    const code = `utils.jsify(${inputValue})`
    return [code, javascriptGenerator.ORDER_NONE]
  }

  /*
   * Allow transformations via different methods
   * inputs
   *   - value to be transformed
   *   - method Map, Regular Expression, JSON-Path
   *   - transformation method input
   * Blockly part
   */
  Blockly.Blocks['oh_transformation'] = {
    init: function () {
      this.appendValueInput('value').setAlign(Blockly.inputs.Align.RIGHT).appendField('transform')
      this.appendValueInput('function')
        .appendField('apply')
        .appendField(new Blockly.FieldDropdown(transformationOptions()), 'type')
        .appendField('with')
        .setCheck(null)

      this.setInputsInline(false)
      this.setOutput(true, null)
      this.setColour(0)

      let thisBlock = this
      this.setTooltip(function () {
        const type = thisBlock.getFieldValue('type')
        switch (type) {
          case '':
            return 'select from the installed transformations. The list is empty if no transformation addons have been installed.'
          case 'MAP':
            return 'transforms an input via a map file. Specify the file as the function.'
          case 'REGEX':
            return 'transforms / filters an input by applying the provided regular expression.'
          case 'JSONPATH':
            return 'transforms / filters a JSON input by executing the provided JSONPath query.'
          default:
            return 'transforms the input with the ' + type + ' transformation.'
        }
      })
      this.setHelpUrl(function () {
        const type = thisBlock.getFieldValue('type')
        return (
          'https://www.openhab.org/docs/configuration/blockly/rules-blockly-run-and-process.html#transform-values-via-map-regex-or-jsonpath-and-others' +
          type.toLowerCase() +
          '/'
        )
      })
    }
  }

  function transformationOptions() {
    if (transformationServices && transformationServices.length > 0) {
      return transformationServices.map((service) => [service, service])
    }
    return [['', '']]
  }

  /*
   * Allow transformations via different methods
   * Code part
   */
  javascriptGenerator.forBlock['oh_transformation'] = function (block) {
    const transformationType = block.getFieldValue('type')
    const transformationFunction = valueToCode(block, 'function', javascriptGenerator.ORDER_ATOMIC)
    const transformationValue = valueToCode(block, 'value', javascriptGenerator.ORDER_ATOMIC)
    return [`actions.Transformation.transform('${transformationType}', ${transformationFunction}, ${transformationValue})`, 0]
  }

  Blockly.Blocks['oh_context_info'] = {
    init: function () {
      this.appendDummyInput()
        .appendField('contextual info')
        .appendField(
          new Blockly.FieldDropdown(
            [
              ['rule UID', 'ruleUID'],
              ['event available', 'eventAvailable'],
              ['event type', 'type'],
              ['new state of item', 'itemState'],
              ['previous state of item', 'oldItemState'],
              ['triggering item name', 'itemName'],
              ['received command', 'itemCommand'],
              ['triggered channel', 'channel'],
              ['triggered event', 'event']
            ],
            this.handleTypeSelection.bind(this)
          ),
          'contextInfo'
        )
      this.contextInfo = this.getFieldValue('contextInfo')
      this.setInputsInline(true)
      this.setOutput(true, null)
      this.setColour(0)
      let thisBlock = this
      this.setTooltip(function () {
        const contextData = thisBlock.getFieldValue('contextInfo')
        const TIP = {
          ruleUID: "The current rule's UID",
          eventAvailable: 'check if the event information is available',
          type: 'the event type name',
          itemState: 'the new item state (only applicable for rules with triggers related to changed and updated items)',
          oldItemState: 'the old item state (only applicable for rules with triggers related to changed and updated items)',
          itemName: 'the item name that caused the event (if relevant)',
          itemCommand: 'the command name that triggered the event',
          channel: 'the channel UID that triggered the event (only applicable for rules including a "trigger channel fired" event)',
          event: 'the channel event type that triggered the event (only applicable for rules including a "trigger channel fired" event)'
        }
        return TIP[contextData]
      })
      this.setHelpUrl(
        'https://www.openhab.org/docs/configuration/blockly/rules-blockly-run-and-process.html#retrieve-rule-context-information'
      )
    },
    onchange: function (event) {
      const contextInfo = this.getFieldValue('contextInfo')
      const asType = this.getFieldValue('asType')

      if (this.contextInfo !== contextInfo) {
        this.contextInfo = contextInfo
        if (contextInfo === 'eventAvailable') {
          this.setOutput(true, 'Boolean')
          return
        }
        if (contextInfo === 'itemName') {
          this.setOutput(true, 'oh_item')
        } else {
          this.setOutput(true, 'String')
        }
      }

      if (this.asType !== asType) {
        this.asType = asType
        if (this.methodName === 'itemState' || this.methodName === 'oldItemState' || this.methodName === 'itemCommand') {
          if (asType === 'asNumber') {
            this.setOutput(true, 'Number')
          } else if (asType === 'asQuantity') {
            this.setOutput(true, 'oh_quantity')
          } else {
            this.setOutput(true, 'String')
          }
        }
      }
    },
    handleTypeSelection: function (methodName) {
      if (this.methodName !== methodName) {
        this.methodName = methodName
        this.updateShape()
      }
    },
    mutationToDom: function () {
      let container = Blockly.utils.xml.createElement('mutation')
      container.setAttribute('asType', this.asType)
      container.setAttribute('contextInfo', this.contextInfo)
      return container
    },
    domToMutation: function (xmlElement) {
      this.contextInfo = xmlElement.getAttribute('contextInfo')
      if (this.contextInfo === 'eventAvailable') {
        this.setOutput(true, 'Boolean')
        return
      }
      if (this.contextInfo === 'itemName') {
        this.setOutput(true, 'oh_item')
      } else {
        this.setOutput(true, 'String')
      }
      this.asType = xmlElement.getAttribute('asType')
      if (this.asType === 'asNumber') {
        this.setOutput(true, 'Number')
      } else if (this.asType === 'asQuantity') {
        this.setOutput(true, 'oh_quantity')
      } else {
        this.setOutput(true, 'String')
      }
    },
    updateShape: function () {
      if (this.methodName === 'itemState' || this.methodName === 'oldItemState' || this.methodName === 'itemCommand') {
        if (!this.getInput('asTypeInput')) {
          this.appendDummyInput('asTypeInput').appendField(
            new Blockly.FieldDropdown([
              ['as String', 'asString'],
              ['as Number', 'asNumber'],
              ['as Quantity', 'asQuantity']
            ]),
            'asType'
          )
        }
      } else {
        if (this.getInput('asTypeInput')) {
          this.removeInput('asTypeInput')
        }
      }
    }
  }

  // mapping of old event  names to the new ones
  let attributeMap = {
    ruleUID: 'ruleUID',
    eventAvailable: 'true', // event always available in new approach
    type: 'event.eventName',
    itemState: '(event.receivedState ?? event.newState)',
    oldItemState: 'event.oldState',
    itemName: 'event.itemName',
    itemCommand: 'event.receivedCommand',
    channel: 'event.channelUID',
    event: 'event.receivedEvent'
  }

  javascriptGenerator.forBlock['oh_context_info'] = function (block) {
    const oldContextInfoName = block.getFieldValue('contextInfo')
    // map attributes to the correct event attribute names
    const contextInfo = attributeMap[oldContextInfoName]

    const type = block.getFieldValue('asType')
    if (contextInfo === 'eventAvailable') return ['(event !== undefined)', javascriptGenerator.ORDER_ATOMIC]
    if (contextInfo === 'ruleUID') return ['ctx.ruleUID', javascriptGenerator.ORDER_ATOMIC]

    if (oldContextInfoName === 'itemState' || oldContextInfoName === 'oldItemState' || oldContextInfoName === 'itemCommand') {
      if (type === 'asNumber') {
        return [`((${contextInfo} !== undefined) ? parseFloat(${contextInfo}) : undefined)`, javascriptGenerator.ORDER_ATOMIC]
      } else if (type === 'asQuantity') {
        return [`((${contextInfo} !== undefined) ? Quantity(${contextInfo}) : undefined)`, javascriptGenerator.ORDER_ATOMIC]
      } else {
        return [`${contextInfo}`, javascriptGenerator.ORDER_ATOMIC]
      }
    }
    return [`${contextInfo}`, javascriptGenerator.ORDER_ATOMIC]
  }

  /*
   * Allows retrieving parameters provided by a rule
   * Blockly part
   */
  Blockly.Blocks['oh_context_attribute'] = {
    init: function () {
      this.appendValueInput('key').appendField('get context attribute').setCheck('String')
      this.setInputsInline(false)
      this.setOutput(true, 'any')
      this.setColour(0)
      this.setHelpUrl(
        'https://www.openhab.org/docs/configuration/blockly/rules-blockly-run-and-process.html#retrieve-context-attribute-from-rule'
      )
      this.setTooltip('Retrieve a specified attribute from the context that could be set from a calling rule or script')
    }
  }

  /*
   * Allows retrieving parameters provided by a rule
   * Code part
   */
  javascriptGenerator.forBlock['oh_context_attribute'] = function (block) {
    const key = valueToCode(block, 'key', javascriptGenerator.ORDER_ATOMIC)
    let code = `ctx[${key}]`
    return [code, 0]
  }

  /*
   * Allows inlining arbitrary code
   * Blockly part
   */
  registerFieldMultilineInput()
  Blockly.Blocks['oh_script_inline'] = {
    init: function () {
      this.appendDummyInput().appendField('inline script (advanced)')
      const code = 'for (var i = 0; i < 10; i++) {\n  console.log(i.toString());\n}'
      this.appendDummyInput().appendField(new FieldMultilineInput(code), 'inlineScript')
      this.setInputsInline(false)
      this.setPreviousStatement(true, null)
      this.setNextStatement(true, null)
      this.setColour(0)
      this.setHelpUrl('https://www.openhab.org/docs/configuration/blockly/rules-blockly-run-and-process.html#inline-script')
      this.setTooltip('Allows inlining arbitrary script code which has to be syntactically correct')
    }
  }

  /*
   * Allows inlining arbitrary code
   * Code part
   */
  javascriptGenerator.forBlock['oh_script_inline'] = function (block) {
    const code = block.getFieldValue('inlineScript') + '\n'
    return code
  }

  Blockly.Blocks['oh_rule_enable'] = {
    init: function () {
      this.appendValueInput('ruleUID').setCheck('String').appendField('Set Rule ')
      this.appendValueInput('enable').appendField('as ').setCheck(['Boolean', 'String'])
      this.setInputsInline(true)
      this.setPreviousStatement(true, null)
      this.setNextStatement(true, null)
      this.setColour(0)
      this.setTooltip('Allows to enable or disable a rule')

      this.setHelpUrl('https://www.openhab.org/docs/configuration/blockly/rules-blockly-run-and-process.html#enableRule')
    }
  }

  javascriptGenerator.forBlock['oh_rule_enable'] = function (block) {
    const ruleUID = valueToCode(block, 'ruleUID', javascriptGenerator.ORDER_ATOMIC)
    const enableValue = valueToCode(block, 'enable', javascriptGenerator.ORDER_ATOMIC)
    const enableType = blockGetCheckedInputType(block, 'enable')
    let enable = enableType === 'Boolean' ? enableValue : enableValue === "'true'" || enableValue === "'enabled'"
    return `rules.setEnabled(${ruleUID}, ${enable});\n`
  }

  /*
   * Allows quick return from a rule. This is useful to stop further processing of a rule.
   * Also allows returning a value from a rule if required which allows using blockly for a script condition
   * Blockly part
   */
  Blockly.Blocks['oh_rule_return'] = {
    init: function () {
      this.appendValueInput('value').appendField('return')
      this.setInputsInline(true)
      this.setPreviousStatement(true, null)
      this.setNextStatement(false, null)
      this.setColour(0)
      this.setTooltip('Allows to return from the rule')

      this.setHelpUrl('https://www.openhab.org/docs/configuration/blockly/rules-blockly-run-and-process.html#returnRule')
    }
  }

  /*
   * Allows quick return from a rule.
   * Code part
   */
  javascriptGenerator.forBlock['oh_rule_return'] = function (block) {
    // we need to enable the wrapper to allow returning from the rule
    javascriptGenerator.provideFunction_('wrapper', ['"use wrapper";'])
    const value = valueToCode(block, 'value', javascriptGenerator.ORDER_ATOMIC)
    return `return ${value} \n`
  }
}
