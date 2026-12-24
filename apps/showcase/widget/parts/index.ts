// Each catalog part's states component, by the part's id. A preview shows one representative
// instance; the full view shows every catalog state as a captioned figure, in catalog order.
import type { Component } from 'svelte';
import ActionNoticeStates from './ActionNoticeStates.svelte';
import BottomSheetStates from './BottomSheetStates.svelte';
import ButtonStates from './ButtonStates.svelte';
import CardStates from './CardStates.svelte';
import ChipStates from './ChipStates.svelte';
import ContextSourcesStates from './ContextSourcesStates.svelte';
import DialogStates from './DialogStates.svelte';
import DisclosureStates from './DisclosureStates.svelte';
import DrawerStates from './DrawerStates.svelte';
import EmptyStateStates from './EmptyStateStates.svelte';
import IconStates from './IconStates.svelte';
import WeatherIconStates from './WeatherIconStates.svelte';
import MediaArtworkStates from './MediaArtworkStates.svelte';
import MediaComparisonStates from './MediaComparisonStates.svelte';
import MediaFrameStates from './MediaFrameStates.svelte';
import MediaIdentityStates from './MediaIdentityStates.svelte';
import MenuStates from './MenuStates.svelte';
import MeterStates from './MeterStates.svelte';
import PlayerQueueStates from './PlayerQueueStates.svelte';
import TooltipStates from './TooltipStates.svelte';
import ToolbarStates from './ToolbarStates.svelte';
import PopoverStates from './PopoverStates.svelte';
import ResultReceiptStates from './ResultReceiptStates.svelte';
import SeekControlStates from './SeekControlStates.svelte';
import RadioGroupStates from './RadioGroupStates.svelte';
import SegmentedControlStates from './SegmentedControlStates.svelte';
import ScrollAreaStates from './ScrollAreaStates.svelte';
import MetadataListStates from './MetadataListStates.svelte';
import CodeBlockStates from './CodeBlockStates.svelte';
import WidgetBoardStates from './WidgetBoardStates.svelte';
import TableStates from './TableStates.svelte';
import SkeletonStates from './SkeletonStates.svelte';
import SliderStates from './SliderStates.svelte';
import SparklineStates from './SparklineStates.svelte';
import StatusBadgeStates from './StatusBadgeStates.svelte';
import TabsStates from './TabsStates.svelte';
import TaskComposerStates from './TaskComposerStates.svelte';
import TaskPanelStates from './TaskPanelStates.svelte';
import TaskStepsStates from './TaskStepsStates.svelte';
import TextAreaStates from './TextAreaStates.svelte';
import NumberInputStates from './NumberInputStates.svelte';
import FileInputStates from './FileInputStates.svelte';
import SelectStates from './SelectStates.svelte';
import SwitchStates from './SwitchStates.svelte';
import CheckboxStates from './CheckboxStates.svelte';
import TextFieldStates from './TextFieldStates.svelte';
import NumberStates from './NumberStates.svelte';
import LiveActivityStates from './LiveActivityStates.svelte';
import ToastStates from './ToastStates.svelte';
import TrendCardStates from './TrendCardStates.svelte';

export type StatesComponent = Component<{ preview?: boolean }>;

export const statesOf: Readonly<Record<string, StatesComponent>> = {
	button: ButtonStates,
	popover: PopoverStates,
	tooltip: TooltipStates,
	toolbar: ToolbarStates,
	menu: MenuStates,
	dialog: DialogStates,
	drawer: DrawerStates,
	'bottom-sheet': BottomSheetStates,
	disclosure: DisclosureStates,
	'segmented-control': SegmentedControlStates,
	'radio-group': RadioGroupStates,
	tabs: TabsStates,
	chip: ChipStates,
	'text-field': TextFieldStates,
	select: SelectStates,
	switch: SwitchStates,
	checkbox: CheckboxStates,
	'number-input': NumberInputStates,
	'file-input': FileInputStates,
	'text-area': TextAreaStates,
	slider: SliderStates,
	'status-badge': StatusBadgeStates,
	'live-activity': LiveActivityStates,
	toast: ToastStates,
	'action-notice': ActionNoticeStates,
	meter: MeterStates,
	skeleton: SkeletonStates,
	'empty-state': EmptyStateStates,
	'result-receipt': ResultReceiptStates,
	card: CardStates,
	'widget-board': WidgetBoardStates,
	table: TableStates,
	'scroll-area': ScrollAreaStates,
	'metadata-list': MetadataListStates,
	'code-block': CodeBlockStates,
	number: NumberStates,
	'trend-card': TrendCardStates,
	sparkline: SparklineStates,
	icon: IconStates,
	'weather-icon': WeatherIconStates,
	'media-artwork': MediaArtworkStates,
	'media-comparison': MediaComparisonStates,
	'media-frame': MediaFrameStates,
	'media-identity': MediaIdentityStates,
	'seek-control': SeekControlStates,
	'player-queue': PlayerQueueStates,
	'task-panel': TaskPanelStates,
	'task-steps': TaskStepsStates,
	'task-composer': TaskComposerStates,
	'context-sources': ContextSourcesStates
};
