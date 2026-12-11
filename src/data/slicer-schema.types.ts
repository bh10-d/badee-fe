export type ParamValue = string | number | boolean;
export type ParamMap = Record<string, ParamValue>;

export interface SlicerOptionMeta {
  key: string;
  type: string;
  label: string;
  tooltip: string;
  unit?: string;
  mode: 'simple' | 'advanced' | 'develop';
  min?: number;
  max?: number;
  multiline?: boolean;
  isCode?: boolean;
  enumValues?: string[];
  enumLabels?: string[];
  defaultValue?: string | number | boolean;
}

export interface SlicerGroupSchema {
  id: string;
  title: string;
  options: string[];
}

export interface SlicerPageSchema {
  id: string;
  title: string;
  groups: SlicerGroupSchema[];
}

export interface SlicerSchemaBundle {
  processPages: SlicerPageSchema[];
  filamentPages: SlicerPageSchema[];
  printerPages: SlicerPageSchema[];
  options: Record<string, SlicerOptionMeta>;
}
