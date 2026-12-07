// definitions for the layout widgets

import { WidgetDefinition, po, pt, pn, pb, pg } from '../helpers.ts'
import { VisibilityGroup, VisibilityParameters } from '../visibility.ts'
import { hideNavbarParam, hideSidebarIconParam, showFullscreenIconParam } from '../pageAppearance.ts'
import { svgEmbeddedGroup, svgEmbeddedParams } from '../svgEmbedded.ts'

export const OhLayoutPageDefinition = () =>
  new WidgetDefinition('oh-layout-page', 'Layout Page', 'Root component for responsive and fixed layout pages')
    .paramGroup(pg('appearance', 'Appearance'), [hideNavbarParam(), hideSidebarIconParam(), showFullscreenIconParam()])
    .params([
      pt('label', 'Label', 'The user-facing page title'),
      po('layoutType', 'Layout Type', 'Choose between a responsive layout and a fixed layout', [
        { value: 'responsive', label: 'Responsive' },
        { value: 'fixed', label: 'Fixed' }
      ]).d('responsive'),
      po('fixedType', 'Fixed Layout Type', 'Choose the layout used when Layout Type is Fixed', [
        { value: 'grid', label: 'Grid' },
        { value: 'canvas', label: 'Canvas' }
      ]).v((_value, configuration) => configuration.layoutType === 'fixed'),
      pn('colNum', 'Number of Columns', 'Number of columns in a fixed grid (default 16)').v(
        (_value, configuration) => configuration.layoutType === 'fixed' && configuration.fixedType !== 'canvas'
      ),
      pn('margin', 'Margin', 'Margin between fixed grid items and the screen (default 10)').v(
        (_value, configuration) => configuration.layoutType === 'fixed' && configuration.fixedType !== 'canvas'
      ),
      pb('verticalCompact', 'Vertical Compact', 'Automatically align fixed grid items from top to bottom (default false)').v(
        (_value, configuration) => configuration.layoutType === 'fixed' && configuration.fixedType !== 'canvas'
      ),
      pn('screenWidth', 'Screen Width', 'Width of a fixed layout in pixels (default 1280)').v(
        (_value, configuration) => configuration.layoutType === 'fixed'
      ),
      pn('screenHeight', 'Screen Height', 'Height of a fixed layout in pixels (default 720)').v(
        (_value, configuration) => configuration.layoutType === 'fixed'
      ),
      pb('scale', 'Scaling', 'Scale fixed layout content to the available screen width (default false)').v(
        (_value, configuration) => configuration.layoutType === 'fixed'
      ),
      pt('imageUrl', 'Image URL', 'Background image URL for a fixed canvas')
        .c('url')
        .v((_value, configuration) => configuration.layoutType === 'fixed' && configuration.fixedType === 'canvas')
    ])

export function OhBlockDescription() {
  return new WidgetDefinition('oh-block', 'Layout Grid Block', 'A block in a grid layout').params([
    pt('title', 'Title', 'Title of the block, displayed above it')
  ])
}

export function OhGridRowDefinition() {
  return new WidgetDefinition('oh-grid-row', 'Layout Grid Row', 'A row in a grid layout')
}

export function OhGridColDefinition() {
  const columnOptions = [5, 10, 15, 20, 25, 30, 33, 35, 40, 45, 50, 55, 60, 65, 66, 70, 75, 80, 85, 90, 95, 100].map((c) => {
    return {
      value: c.toString(),
      label: `${c} %`
    }
  })

  return new WidgetDefinition('oh-grid-col', 'Layout Grid Column', 'A column in a grid layout').params([
    po('width', 'Width', 'Standard Width', columnOptions),
    po('xsmall', 'Width (XS)', 'Column width when app width >= 480px', columnOptions),
    po('small', 'Width (S)', 'Column width when app width >= 568px', columnOptions),
    po('medium', 'Width (M)', 'Column width when app width >= 720px', columnOptions),
    po('large', 'Width (L)', 'Column width when app width >= 1024px', columnOptions),
    po('xlarge', 'Width (XL)', 'Column width when app width >= 1200px', columnOptions)
  ])
}

export function OhMasonryDefinition() {
  return new WidgetDefinition('oh-masonry', 'Masonry Layout', 'Arranges widgets automatically depending on the screen size').params([
    po('flavor', 'Flavor', 'Choose the implementation of the masonry layout', [
      { value: 'vue-masonry-css', label: 'vue-masonry-css' },
      { value: 'css-grid', label: 'CSS Grid (no library)' }
    ])
  ])
}

export function OhGridLayoutDefinition() {
  return new WidgetDefinition('oh-grid-layout', 'Fixed Grid Layout', 'Arranges widgets on a grid of squares with user-defined sizes')
    .paramGroup(pg('layout', 'Layout Settings'), [
      pn('colNum', 'Number of Columns', 'Number of columns across the page (default 16, limited to a minimum widget width of 50px)'),
      pn('margin', 'Margin', 'Margin between items and to screen (default 10)'),
      pb('verticalCompact', 'Vertical Compact', 'Automatically align items from top to bottom (default false)').v(
        (_value, configuration) => {
          return configuration.layoutType !== 'fixed'
        }
      )
    ])
    .paramGroup(pg('screenSettings', 'Screen Settings'), [
      pn('screenWidth', 'Screen Width', 'Screen width in pixels (default 1280)').v((_value, configuration) => {
        return configuration.layoutType === 'fixed'
      }),
      pn('screenHeight', 'Screen Height', 'Screen height in pixels (default 720)').v((_value, configuration) => {
        return configuration.layoutType === 'fixed'
      }),
      pb('scale', 'Scaling', 'Scale content to other screen widths (can lead to unexpected styling issues) (default false)').v(
        (_value, configuration) => {
          return configuration.layoutType === 'fixed'
        }
      )
    ])
    .paramGroup(pg('appearance', 'Appearance'), [
      hideNavbarParam((_value, configuration) => {
        return configuration.layoutType === 'fixed'
      }),
      hideSidebarIconParam(),
      showFullscreenIconParam()
    ])
}

export function OhCanvasItemDefinition() {
  return new WidgetDefinition('oh-canvas-item', 'Canvas Item', 'Specific attributes to display widgets on a canvas.').paramGroup(
    pg('appearance', 'Layout Settings'),
    [
      pb('notStyled', 'Preserve classic style', 'Preserve classic appearance of widgets as in standard layout pages.'),
      pb('noCanvasShadow', 'No elements shadow', 'Do not shadow inner elements of standard widgets').v((_value, configuration) => {
        return configuration.notStyled !== true
      }),
      pn('x', 'X Position', 'X position of the widget on the canvas (default 20)'),
      pn('y', 'Y Position', 'Y position of the widget on the canvas (default 20)'),
      pn('w', 'Width', 'Width of the widget on the canvas (default 100)'),
      pn('h', 'Height', 'Height of the widget on the canvas (default 100)')
    ]
  )
}

export function OhCanvasLayoutDefinition() {
  return new WidgetDefinition(
    'oh-canvas-layout',
    'Canvas Layout',
    'Position widgets on a canvas layout with arbitrary position and size down to pixel resolution'
  )
    .paramGroup(pg('layout', 'Layout Settings'), [pn('grid', 'Grid size', 'Grid size in pixels used to snap content (default 20)')])
    .paramGroup(pg('screenSettings', 'Screen Settings'), [
      pn('screenWidth', 'Screen Width', 'Screen width in pixels (default 1280)'),
      pn('screenHeight', 'Screen Height', 'Screen height in pixels (default 720)'),
      pb('scale', 'Scaling', 'Scale content to screen width (can lead to unexpected styling issues) (default false)'),
      pt('imageUrl', 'Image URL', 'The URL of the image to display as background').c('url'),
      pt(
        'imageSrcSet',
        'Image Source Set',
        'The src-set attribute of background image element to take into account multiple device resolutions. For example: "/static/floorplans/floor-0.jpg, /static/floorplans/floor-0@2x.jpg 2x"'
      )
    ])
    .paramGroup(svgEmbeddedGroup, svgEmbeddedParams)
    .paramGroup(pg('appearance', 'Appearance'), [
      hideNavbarParam((_value, configuration) => {
        return configuration.layoutType === 'fixed'
      }),
      hideSidebarIconParam(),
      showFullscreenIconParam(),
      pb('gridEnable', 'Enable Grid', 'Show grid on canvas (default false)').a(),
      pn('activeIdx', 'Active Layer Index', 'Index of the active layer (default 0)').a()
    ])
    .paramGroup(pg('shadow', 'Canvas items shadow'), [
      pt('boxShadow', 'Box shadow', 'Shadow applied to box elements (box-shadow CSS syntax).').a(),
      pt('textShadow', 'Text shadow', 'Shadow applied to text elements or font icons (text-shadow CSS syntax)').a(),
      pt('filterShadow', 'Filter Shadow', 'Shadow applied to raster or SVG image elements (filter: drop-shadow() CSS syntax)').m()
    ])
}

export function OhCanvasLayerDefinition() {
  return new WidgetDefinition('oh-canvas-layer', 'Canvas Layer', 'Layer for grouping widgets in canvas')
    .params([
      pt('layerName', 'Name', 'Layer name (for editor)'),
      pb(
        'preload',
        'Pre-load',
        'Pre-load layer contents so that switching layer visibility is faster and dynamic widgets are immediately displayed in their current state. Initial page load might be longer (default false)'
      ).a(),
      pb('editVisible', 'Edit Mode Visible', 'Layer is visible in edit mode (default true)').v(() => false)
    ])
    .paramGroup(VisibilityGroup(), VisibilityParameters())
}
