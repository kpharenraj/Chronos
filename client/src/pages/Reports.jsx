import LocalFireDepartmentOutlinedIcon from '@mui/icons-material/LocalFireDepartmentOutlined';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Skeleton,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useTheme
} from '@mui/material';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis
} from 'recharts';
import { fetchReviews, fetchStats } from '../features/reports/reportsSlice.js';
import useNow from '../hooks/useNow.js';
import { addDays, formatDate, todayStr, weekdayOf } from '../utils/time.js';
import { getUserTimezone } from '../utils/userTimezone.js';
import { BLOCK_COLOR_SWATCHES } from '../constants/blockColors.js';
import { getBlockColorStyle } from '../utils/blockColorStyle.js';

const heatmapSwatches = [
  BLOCK_COLOR_SWATCHES[6],
  BLOCK_COLOR_SWATCHES[0],
  BLOCK_COLOR_SWATCHES[4],
  BLOCK_COLOR_SWATCHES[1],
  BLOCK_COLOR_SWATCHES[5]
];
const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getCompletionColor(percent) {
  if (percent >= 70) {
    return BLOCK_COLOR_SWATCHES[1].value;
  }
  if (percent >= 40) {
    return BLOCK_COLOR_SWATCHES[4].value;
  }
  return BLOCK_COLOR_SWATCHES[2].value;
}

function getHeatmapColor(percent) {
  if (percent >= 90) return heatmapSwatches[4].value;
  if (percent >= 70) return heatmapSwatches[3].value;
  if (percent >= 40) return heatmapSwatches[2].value;
  if (percent > 0) return heatmapSwatches[1].value;
  return heatmapSwatches[0].value;
}

function getAverageCompletion(daily = []) {
  if (daily.length === 0) {
    return 0;
  }
  return Math.round(daily.reduce((total, item) => total + Number(item.percent || 0), 0) / daily.length);
}

function getDailyPercent(item) {
  if (item.progress === undefined || item.progress === null) {
    return Number(item.percent) || 0;
  }
  const scheduled = Number(item.scheduled) || 0;
  return scheduled > 0
    ? Math.round((Number(item.progress) / scheduled) * 100)
    : 0;
}

function formatDay(date, format = 'MMM D') {
  return formatDate(date, format);
}

function MetricCard({ label, value, icon }) {
  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardContent>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
          {icon}
          <Typography variant="body2" color="text.secondary">
            {label}
          </Typography>
        </Stack>
        <Typography variant="h4" component="p" fontWeight={700}>
          {value}
        </Typography>
      </CardContent>
    </Card>
  );
}

function ChartCard({ title, children }) {
  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardContent>
        <Typography variant="h6" component="h2" sx={{ mb: 2 }}>
          {title}
        </Typography>
        {children}
      </CardContent>
    </Card>
  );
}

function ChartSkeleton() {
  return <Skeleton variant="rounded" height={280} />;
}

function NoChartData({ children }) {
  return (
    <Box
      sx={{
        minHeight: 280,
        display: 'grid',
        placeItems: 'center',
        color: 'text.secondary'
      }}
    >
      <Typography>{children}</Typography>
    </Box>
  );
}

export default function Reports() {
  const dispatch = useDispatch();
  const theme = useTheme();
  const timezone = useSelector(getUserTimezone);
  const now = useNow();
  const {
    data,
    heatmapData,
    reviews,
    loading,
    heatmapLoading,
    reviewsLoading,
    error,
    heatmapError,
    reviewsError
  } = useSelector((state) => state.reports);
  const blocks = useSelector((state) => state.blocks.items);
  const [range, setRange] = useState('week');
  const lastRangeKeyRef = useRef(null);
  const heatmapRequestedRef = useRef(null);
  const today = todayStr(timezone, now);
  const rangeLength = range === 'week' ? 7 : 30;
  const to = today;
  const from = addDays(today, -(rangeLength - 1));
  const heatmapFrom = addDays(today, -83);

  useEffect(() => {
    const rangeKey = `${timezone}:${from}:${to}`;
    if (lastRangeKeyRef.current === rangeKey) {
      return;
    }
    lastRangeKeyRef.current = rangeKey;
    dispatch(fetchStats({ from, to }));
    dispatch(fetchReviews({ from, to }));
  }, [dispatch, from, to, timezone]);

  useEffect(() => {
    const heatmapKey = `${timezone}:${today}`;
    if (heatmapRequestedRef.current === heatmapKey) {
      return;
    }
    heatmapRequestedRef.current = heatmapKey;
    dispatch(fetchStats({
      from: heatmapFrom,
      to: today,
      forHeatmap: true
    }));
  }, [dispatch, heatmapFrom, today, timezone]);

  const daily = useMemo(() => data?.daily || [], [data?.daily]);
  const totals = data?.totals || {};
  const chartDaily = useMemo(
    () => daily.map((item) => ({
      ...item,
      percent: getDailyPercent(item),
      label: formatDay(item.date, 'ddd D')
    })),
    [daily]
  );
  const taskMinuteTotals = useMemo(() => {
    const flexibleBlocks = new Map(
      blocks
        .filter((block) => block.type === 'flexible')
        .map((block) => [String(block._id), block])
    );
    return daily.reduce((totals, day) => {
      for (const progress of day.blocks || []) {
        const block = flexibleBlocks.get(String(progress.block));
        if (!block) continue;
        const planned = (block.tasks || []).reduce(
          (sum, task) => sum + Number(task.minutes || 0),
          0
        );
        totals.planned += planned;
        totals.done += Math.round(planned * Number(progress.progress || 0));
      }
      return totals;
    }, { done: 0, planned: 0 });
  }, [blocks, daily]);
  const chartReviews = useMemo(
    () => reviews.map((review) => ({
      ...review,
      rating: Number(review.rating),
      label: formatDay(review.date, 'ddd D')
    })),
    [reviews]
  );
  const categoryColors = useMemo(() => {
    const colors = new Map();
    blocks.forEach((block) => {
      const category = block.category || 'Uncategorized';
      if (block.color && !colors.has(category)) {
        colors.set(category, getBlockColorStyle(block.color, theme).background);
      }
    });
    return colors;
  }, [blocks, theme]);
  const categories = useMemo(
    () => (data?.byCategory || [])
      .filter((category) => Number(category.done) > 0)
      .map((category, index) => ({
        ...category,
        color: getBlockColorStyle(
          categoryColors.get(category.category)
            || BLOCK_COLOR_SWATCHES[index % BLOCK_COLOR_SWATCHES.length].value,
          theme
        ).background
      })),
    [categoryColors, data?.byCategory, theme]
  );
  const heatmapCells = useMemo(() => {
    const days = heatmapData?.daily || [];
    const firstWeekday = days.length > 0 ? weekdayOf(days[0].date) : 0;
    return days.map((item, index) => {
      const percent = getDailyPercent(item);
      const color = getBlockColorStyle(getHeatmapColor(percent), theme);
      return {
        ...item,
        week: Math.floor(index / 7),
        weekday: (firstWeekday + index) % 7,
        percent,
        color: color.background,
        border: color.border
      };
    });
  }, [heatmapData, theme]);
  const hasActivity = Boolean(
    daily.some((item) => Number(item.scheduled) > 0)
    || Object.values(totals).some((value) => Number(value) > 0)
    || reviews.length > 0
  );
  const fetchError = error || heatmapError || reviewsError;

  function handleRetry() {
    dispatch(fetchStats({ from, to }));
    dispatch(fetchReviews({ from, to }));
    dispatch(fetchStats({
      from: heatmapFrom,
      to: today,
      forHeatmap: true
    }));
  }

  function handleRangeChange(_, nextRange) {
    if (nextRange) {
      setRange(nextRange);
    }
  }

  const chartStyle = {
    contentStyle: {
      backgroundColor: theme.palette.background.paper,
      border: `1px solid ${theme.palette.divider}`,
      borderRadius: theme.shape.borderRadius
    },
    labelStyle: { color: theme.palette.text.primary },
    itemStyle: { color: theme.palette.text.primary }
  };

  return (
    <Stack spacing={3}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={2}
      >
        <Box>
          <Typography variant="h4" component="h1" fontWeight={700}>
            Reports
          </Typography>
          <Typography color="text.secondary">
            Review your consistency and progress over time.
          </Typography>
        </Box>
        <ToggleButtonGroup
          value={range}
          exclusive
          onChange={handleRangeChange}
          aria-label="Report date range"
          size="small"
        >
          <ToggleButton value="week">Week</ToggleButton>
          <ToggleButton value="month">Month</ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      {fetchError && (
        <Alert
          severity="error"
          action={(
            <Button
              color="inherit"
              size="small"
              onClick={handleRetry}
            >
              Retry
            </Button>
          )}
        >
          {fetchError}
        </Alert>
      )}

      {data && !loading && !reviewsLoading && !fetchError && !hasActivity && (
        <Alert severity="info">
          No report data yet. Complete a block or save a daily review to see your progress here.
        </Alert>
      )}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' },
          gap: 2
        }}
      >
        {loading ? (
          Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} variant="rounded" height={112} />
          ))
        ) : (
          <>
            <MetricCard
              label="Current streak"
              value={`${data?.streak?.current ?? 0} days`}
              icon={<LocalFireDepartmentOutlinedIcon color="warning" />}
            />
            <MetricCard
              label="Best streak"
              value={`${data?.streak?.best ?? 0} days`}
            />
            <MetricCard
              label="Average completion"
              value={`${getAverageCompletion(chartDaily)}%`}
            />
            <MetricCard
              label="Blocks done"
              value={totals.done ?? 0}
            />
            <MetricCard
              label="Flexible task minutes"
              value={`${taskMinuteTotals.done} / ${taskMinuteTotals.planned} min`}
            />
          </>
        )}
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, minmax(0, 1fr))' },
          gap: 2
        }}
      >
        <ChartCard title="Daily completion">
          {loading ? (
            <ChartSkeleton />
          ) : chartDaily.length === 0 ? (
            <NoChartData>No data yet</NoChartData>
          ) : (
            <Box sx={{ width: '100%', minWidth: 0, height: { xs: 240, sm: 280 } }}>
              <ResponsiveContainer>
                <BarChart data={chartDaily} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                  <CartesianGrid stroke={theme.palette.divider} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: theme.palette.text.secondary, fontSize: 12 }}
                    axisLine={{ stroke: theme.palette.divider }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 20, 40, 60, 80, 100]}
                    tick={{ fill: theme.palette.text.secondary, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                  />
                  <ChartTooltip
                    {...chartStyle}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.date || ''}
                    formatter={(value) => [`${value}%`, 'Completion']}
                  />
                  <ReferenceLine y={70} stroke={theme.palette.primary.light} strokeDasharray="4 4" />
                  <Bar dataKey="percent" name="Completion" radius={[4, 4, 0, 0]}>
                    {chartDaily.map((item) => (
                      <Cell key={item.date} fill={getCompletionColor(item.percent)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Box>
          )}
        </ChartCard>

        <ChartCard title="Completed tasks and blocks by category">
          {loading ? (
            <ChartSkeleton />
          ) : categories.length === 0 ? (
            <NoChartData>No data yet</NoChartData>
          ) : (
            <Box sx={{ width: '100%', minWidth: 0, height: { xs: 240, sm: 280 } }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={categories}
                    dataKey="done"
                    nameKey="category"
                    innerRadius={62}
                    outerRadius={92}
                    paddingAngle={3}
                  >
                    {categories.map((category) => (
                      <Cell key={category.category} fill={category.color} />
                    ))}
                  </Pie>
                  <ChartTooltip
                    {...chartStyle}
                    formatter={(value, name) => [value, name]}
                  />
                  <Legend
                    verticalAlign="bottom"
                    height={36}
                    wrapperStyle={{ color: theme.palette.text.secondary }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </Box>
          )}
        </ChartCard>

        <ChartCard title="Last 12 weeks">
          {heatmapLoading && !heatmapData ? (
            <Skeleton variant="rounded" height={164} />
          ) : heatmapCells.length === 0 ? (
            <NoChartData>No data yet</NoChartData>
          ) : (
            <Stack spacing={1.5}>
              <Box sx={{ width: '100%', overflowX: 'auto', py: 1 }}>
                <Box
                  sx={{
                    display: 'grid',
                    width: 'max-content',
                    gridTemplateColumns: `32px repeat(12, 14px)`,
                    gridTemplateRows: 'repeat(7, 14px)',
                    gap: '4px',
                    justifyContent: 'center'
                  }}
                >
                {weekdayNames.map((day, index) => (
                  <Typography
                    key={day}
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      gridColumn: 1,
                      gridRow: index + 1,
                      alignSelf: 'center',
                      fontSize: '0.65rem'
                    }}
                  >
                    {index % 2 === 1 ? day : ''}
                  </Typography>
                ))}
                {heatmapCells.map((cell) => (
                  <Tooltip
                    key={cell.date}
                    title={`${formatDay(cell.date, 'MMM D, YYYY')}: ${cell.percent}%`}
                    arrow
                  >
                    <Box
                      component="span"
                      role="img"
                      aria-label={`${cell.date}: ${cell.percent}% completion`}
                      sx={{
                        gridColumn: cell.week + 2,
                        gridRow: cell.weekday + 1,
                        width: 14,
                        height: 14,
                        borderRadius: '3px',
                        bgcolor: cell.color,
                        border: `1px solid ${cell.border}`
                      }}
                    />
                  </Tooltip>
                ))}
                </Box>
              </Box>
              <Stack
                direction="row"
                spacing={1}
                alignItems="center"
                justifyContent="flex-end"
                flexWrap="wrap"
              >
                <Typography variant="caption" color="text.secondary">Less</Typography>
                {heatmapSwatches.map((shade) => {
                  const colorStyle = getBlockColorStyle(shade.value, theme);
                  return (
                    <Box
                      key={shade.value}
                      aria-label={shade.label}
                      sx={{
                        width: 12,
                        height: 12,
                        borderRadius: '3px',
                        bgcolor: colorStyle.background,
                        border: `1px solid ${colorStyle.border}`
                      }}
                    />
                  );
                })}
                <Typography variant="caption" color="text.secondary">More</Typography>
              </Stack>
            </Stack>
          )}
        </ChartCard>

        <ChartCard title={`${range === 'week' ? 'Weekly' : 'Monthly'} summary`}>
          {loading ? (
            <Stack spacing={1}>
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} variant="rounded" height={34} />
              ))}
            </Stack>
          ) : (
            <Stack spacing={1.5}>
              {[
                ['Blocks done', totals.done ?? 0],
                ['Blocks skipped', totals.skipped ?? 0],
                ['Blocks missed', totals.missed ?? 0],
                ['Todos completed', totals.todosCompleted ?? 0],
                ['Goals achieved', totals.goalsAchieved ?? 0]
              ].map(([label, value]) => (
                <Stack
                  key={label}
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                >
                  <Typography color="text.secondary">{label}</Typography>
                  <Typography fontWeight={700}>{value}</Typography>
                </Stack>
              ))}
            </Stack>
          )}
        </ChartCard>

        <Box sx={{ gridColumn: { xs: 'auto', lg: '1 / -1' } }}>
          <ChartCard title="Daily review ratings">
            {reviewsLoading ? (
              <ChartSkeleton />
            ) : chartReviews.length === 0 ? (
              <NoChartData>No reviews yet</NoChartData>
            ) : (
              <Box sx={{ width: '100%', minWidth: 0, height: { xs: 240, sm: 280 } }}>
                <ResponsiveContainer>
                  <LineChart data={chartReviews} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                    <CartesianGrid stroke={theme.palette.divider} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: theme.palette.text.secondary, fontSize: 12 }}
                      axisLine={{ stroke: theme.palette.divider }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[1, 5]}
                      ticks={[1, 2, 3, 4, 5]}
                      tick={{ fill: theme.palette.text.secondary, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <ChartTooltip
                      {...chartStyle}
                      labelFormatter={(_, payload) => payload?.[0]?.payload?.date || ''}
                      formatter={(value) => [value, 'Rating']}
                    />
                    <Line
                      type="monotone"
                      dataKey="rating"
                      name="Rating"
                      stroke={theme.palette.primary.main}
                      strokeWidth={3}
                      dot={{ fill: theme.palette.primary.main, r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </Box>
            )}
          </ChartCard>
        </Box>
      </Box>
    </Stack>
  );
}
