// A synthetic dashboard: an invented coffee roaster with invented numbers. No live data, no clock.
import type { TableColumn } from '@kneadui/core/table';

const money = { style: 'currency', currency: 'USD', maximumFractionDigits: 0 } as const;

export const figures = [
	{
		id: 'revenue',
		label: 'Revenue',
		value: 48210,
		format: money as Intl.NumberFormatOptions,
		change: 'Up $3,140 from last week',
		points: [6120, 6480, 6350, 7010, 6890, 7440, 7920]
	},
	{
		id: 'orders',
		label: 'Orders',
		value: 1284,
		format: undefined,
		change: 'Up 96 from last week',
		points: [161, 172, 168, 180, 190, 204, 209]
	},
	{
		id: 'subscribers',
		label: 'Subscribers',
		value: 3906,
		format: undefined,
		change: 'Up 41 from last week',
		points: [3865, 3871, 3870, 3882, 3890, 3899, 3906]
	},
	{
		id: 'refunds',
		label: 'Refunds',
		value: 12,
		format: undefined,
		change: 'Down 5 from last week',
		points: [3, 1, 4, 2, 1, 1, 0]
	}
];

export interface Day {
	readonly name: string;
	readonly orders: string;
	readonly revenue: string;
}

export const dayColumns: TableColumn[] = [
	{ id: 'name', label: 'Day', rowHeader: true },
	{ id: 'orders', label: 'Orders', align: 'end' },
	{ id: 'revenue', label: 'Revenue', align: 'end' }
];

const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** The points behind the Revenue and Orders tiles, day by day. */
export const days: Day[] = dayNames.map((name, index) => ({
	name,
	orders: String(figures[1].points[index]),
	revenue: `$${figures[0].points[index].toLocaleString('en-US')}`
}));

export interface Roast {
	readonly name: string;
	readonly bags: string;
	readonly revenue: string;
}

export const roastColumns: TableColumn[] = [
	{ id: 'name', label: 'Roast', rowHeader: true },
	{ id: 'bags', label: 'Bags', align: 'end' },
	{ id: 'revenue', label: 'Revenue', align: 'end' }
];

export const roasts: Roast[] = [
	{ name: 'Harbor Blend', bags: '412', revenue: '$7,416' },
	{ name: 'Night Ferry', bags: '355', revenue: '$6,745' },
	{ name: 'Orchard', bags: '298', revenue: '$6,258' },
	{ name: 'Decaf Lantern', bags: '121', revenue: '$2,299' }
];

export interface Order {
	readonly id: string;
	readonly customer: string;
	readonly total: string;
	readonly state: 'Packing' | 'Shipped' | 'Address missing';
}

export const orderColumns: TableColumn[] = [
	{ id: 'customer', label: 'Customer', rowHeader: true },
	{ id: 'state', label: 'State' },
	{ id: 'total', label: 'Total', align: 'end' }
];

export const orders: Order[] = [
	{ id: '#5120', customer: 'Corner Street Café', total: '$486', state: 'Address missing' },
	{ id: '#5119', customer: 'R. Alvarez', total: '$38', state: 'Packing' },
	{ id: '#5118', customer: 'Tidewater Books', total: '$212', state: 'Shipped' },
	{ id: '#5117', customer: 'M. Osei', total: '$54', state: 'Shipped' }
];
