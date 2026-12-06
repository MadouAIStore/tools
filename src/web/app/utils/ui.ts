/** 下拉框、分段选择、单选卡片的选项 */
export interface SelectOption<V> {
  value: V
  label: string
  description?: string
  icon?: string
  /** icon 是彩色的标志（如支付方式），原样显示，不着色 */
  logo?: boolean
  disabled?: boolean
  /** 分段选择上的数字角标 */
  count?: number
}

/** 下拉菜单的一项；divider 为分隔线 */
export interface DropdownItem {
  key: string
  label: string
  icon?: string
  danger?: boolean
  divider?: boolean
  /** 单选的一组里当前选中的那一项：右边打一个勾 */
  checked?: boolean
}
