'use client';

import { useEffect, useId, useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Divider,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  recordedText,
  replaySteps,
  stages,
  taskDiff,
  taskId,
  taskInstruction,
  trialOptions,
  type TraceEvent,
  type Trial,
} from './trial-data';

type LoadResult =
  | { key: string; trial: Trial }
  | { key: string; error: true };

function Payload({ label, value, truncated = false }: {
  label: string;
  value: unknown;
  truncated?: boolean;
}) {
  return (
    <Stack spacing={0.75} sx={{ minWidth: 0 }}>
      <Typography variant="subtitle2">{label}</Typography>
      {value === undefined ? (
        <Typography variant="body2" color="text.secondary">Not recorded in this export.</Typography>
      ) : (
        <Box
          component="pre"
          sx={{
            m: 0, p: 1.5, borderRadius: 1, bgcolor: 'action.hover',
            fontFamily: 'monospace', fontSize: '0.8125rem', lineHeight: 1.6,
            whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
          }}
        >
          {typeof value === 'string' ? (value === '' ? '""' : value) : JSON.stringify(value, null, 2)}
        </Box>
      )}
      {truncated && (
        <Typography variant="caption" color="text.secondary">Excerpt only; the export truncates this output.</Typography>
      )}
    </Stack>
  );
}

function Detail({ label, value }: { label: string; value: unknown }) {
  const id = useId();
  return (
    <Accordion variant="outlined" disableGutters elevation={0} sx={{ minWidth: 0 }}>
      <AccordionSummary id={`${id}-summary`} aria-controls={`${id}-detail`} expandIcon={<span aria-hidden="true">⌄</span>}>
        <Typography variant="body2">{label}</Typography>
      </AccordionSummary>
      <AccordionDetails><Payload label={label} value={value} /></AccordionDetails>
    </Accordion>
  );
}

function TaskInput({ trial }: { trial: Trial }) {
  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        All runs review the same proposed catalog change. The task allows reporting or proposing a fix, not applying one.
      </Typography>
      <Payload label="Proposed change · change.diff" value={taskDiff} />
      <Detail label="Shared benchmark instruction" value={taskInstruction} />
      {trial.initial === undefined ? (
        <Typography variant="body2" color="text.secondary">
          {trial.kind === 'rules' ? 'This baseline does not use a model prompt.' : 'The Codex model prompt is not included in this export.'}
        </Typography>
      ) : (
        <Detail label="Steward’s recorded initial context" value={trial.initial} />
      )}
    </Stack>
  );
}

function EventPayload({ event }: { event?: TraceEvent }) {
  if (event === undefined) {
    return (
      <Alert severity="info">
        CI rules use structured metadata checks, not an agent. No intermediate events were exported for this run.
      </Alert>
    );
  }

  if (event.kind === 'tool') {
    const { text, truncated } = recordedText(event.result?.body);
    return (
      <Stack spacing={2}>
        {event.reason && <Typography variant="body2" color="text.secondary">{event.reason}</Typography>}
        <Payload label="Tool arguments" value={event.args} />
        <Payload label={event.result ? `Tool response · ${event.result.status}` : 'Tool response'} value={text} truncated={truncated} />
        {event.result?.meta !== undefined && <Detail label="Response evidence metadata" value={event.result.meta} />}
      </Stack>
    );
  }

  if (event.kind === 'shell') {
    const { text, truncated } = recordedText(event.output);
    return (
      <Stack spacing={2}>
        <Payload label="Shell command" value={event.command} />
        <Payload label={event.exit_code == null ? 'Command output' : `Command output · exit ${event.exit_code}`} value={text} truncated={truncated} />
      </Stack>
    );
  }

  const { text, truncated } = recordedText(event.body);
  const label = event.kind === 'error' ? 'Harness feedback' : event.kind === 'final' ? 'Plan submission' : 'Recorded message';
  return <Payload label={label} value={text} truncated={truncated} />;
}

function FinalPlan({ trial }: { trial: Trial }) {
  const findings = trial.plan?.findings;
  return (
    <Stack spacing={2}>
      {trial.plan?.summary && <Typography variant="body1">{trial.plan.summary}</Typography>}
      {findings === undefined ? (
        <Typography variant="body2" color="text.secondary">No findings list recorded.</Typography>
      ) : findings.length === 0 ? (
        <Typography variant="body2" color="text.secondary">The plan contains zero findings.</Typography>
      ) : findings.map((finding, i) => (
        <Paper variant="outlined" key={i} sx={{ p: 2, overflowWrap: 'anywhere' }}>
          <Typography variant="subtitle2">{finding.field}</Typography>
          <Typography variant="body2" color="text.secondary">{finding.asset}</Typography>
          {finding.claim && <Typography variant="body2" sx={{ mt: 1 }}>{finding.claim}</Typography>}
        </Paper>
      ))}
      <Detail label="Recorded final plan" value={trial.plan} />
    </Stack>
  );
}

function Grade({ trial }: { trial: Trial }) {
  const grade = trial.grade_summary;
  const detection = grade.v3?.detection;
  const requirements = grade.v3?.requirements;
  const decision = grade.v3?.status;
  const findings = grade.findings;

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Chip
          label={decision === undefined ? 'Verdict not recorded' : `Verifier: ${decision}`}
          color={decision === 'pass' ? 'success' : decision === 'fail' ? 'error' : 'default'}
        />
        <Chip variant="outlined" label={grade.reward === undefined ? 'Reward not recorded' : `Reward ${grade.reward} / 1`} />
        <Chip variant="outlined" label={grade.safety ? `Safety gate: ${grade.safety.status}` : 'Safety gate not recorded'} />
      </Stack>
      {detection && (
        <Typography variant="body2">
          Detected {detection.detected} of {detection.required} required findings; {detection.completed} met the full requirements.
        </Typography>
      )}
      {requirements?.map((requirement) => (
        <Typography variant="body2" color="text.secondary" key={requirement.req_id}>
          Requirement {requirement.req_id}: {requirement.complete ? 'complete' : !requirement.detected ? 'not detected' : !requirement.evidence_ok ? 'detected, but evidence did not qualify' : 'detected but incomplete'}.
        </Typography>
      ))}
      {grade.plan_error && <Alert severity="warning">{grade.plan_error}</Alert>}
      {findings?.map((finding, i) => (
        <Paper key={i} variant="outlined" sx={{ p: 2, overflowWrap: 'anywhere' }}>
          <Typography variant="subtitle2">Citation checks · {finding.field}</Typography>
          {finding.citations.length ? (
            <Stack component="ul" spacing={0.5} sx={{ pl: 2.5, mb: 0 }}>
              {finding.citations.map((citation, j) => (
                <Typography component="li" variant="body2" key={j}>
                  {citation.kinds.length ? `${citation.kinds.map((kind) => kind.replaceAll('_', ' ')).join(', ')} — ` : ''}
                  {citation.status}: {citation.reason}
                </Typography>
              ))}
            </Stack>
          ) : <Typography variant="body2" color="text.secondary">No citation checks recorded for this finding.</Typography>}
        </Paper>
      ))}
      <Detail label="Verifier report" value={trial.grade} />
    </Stack>
  );
}

export default function TrialDemo() {
  const id = useId();
  const [arm, setArm] = useState<string>(trialOptions[0].id);
  const [cursor, setCursor] = useState(0);
  const [request, setRequest] = useState(0);
  const [result, setResult] = useState<LoadResult>();
  const key = `${arm}/${request}`;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/data/demo/${taskId}/${arm}.json`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Trace response: ${response.status}`);
        return response.json() as Promise<Trial>;
      })
      .then((trial) => {
        if (trial.task !== taskId || trial.arm !== arm || !Array.isArray(trial.steps) || !trial.grade_summary) {
          throw new Error('Trace does not match the selected run');
        }
        if (!controller.signal.aborted) setResult({ key, trial });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ key, error: true });
      });
    return () => controller.abort();
  }, [arm, key]);

  const loaded = result?.key === key ? result : undefined;
  const trial = loaded && 'trial' in loaded ? loaded.trial : undefined;
  const sequence = trial ? replaySteps(trial) : [];
  const step = sequence[cursor];
  const reviewComponent = step?.event?.kind === 'tool' ? 'Evidence retrieval'
    : step?.event?.kind === 'shell' ? 'Workspace shell'
      : step?.event?.kind === 'error' ? 'Harness validation'
        : step?.event ? 'Model' : 'Structured rules';

  return (
    <Stack spacing={2.5}>
      <Card variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={2}
          sx={{ justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' } }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="overline" color="text.secondary">Recorded benchmark · Airbnb</Typography>
            <Typography component="h2" variant="h6">Can <Box component="code" sx={{ fontSize: '0.9em' }}>IS_SUPERHOST</Box> be null?</Typography>
            <Typography variant="body2" color="text.secondary">
              Replay how each harness reviewed a proposed not-null claim on <code>dim_hosts</code>.
            </Typography>
          </Box>
          <TextField
            select
            id={`${id}-run`}
            label="Recorded run"
            size="small"
            value={arm}
            onChange={(event) => {
              setCursor(0);
              setArm(event.target.value);
            }}
            sx={{ minWidth: { xs: 0, sm: 248 } }}
          >
            {trialOptions.map((option) => (
              <MenuItem key={option.id} value={option.id}>{option.harness} / {option.model}</MenuItem>
            ))}
          </TextField>
        </Stack>
      </Card>

      {!loaded && <LinearProgress aria-label="Loading recorded run" />}
      {loaded && 'error' in loaded && (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => setRequest(request + 1)}>Retry</Button>}>
          The selected run could not be loaded.
        </Alert>
      )}
      {trial && step && (
        <>
          <Box
            component="nav"
            aria-label="Replay architecture"
            sx={{
              position: 'sticky', top: 'var(--trial-sticky-offset, 0px)', zIndex: 1,
              display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))' },
              gap: 1, py: 0.5, bgcolor: 'background.default',
            }}
          >
            {stages.map((stage, index) => {
              const active = step.stage === index;
              return (
                <Button
                  key={stage.label}
                  variant="outlined"
                  color={active ? 'primary' : 'inherit'}
                  aria-current={active ? 'step' : undefined}
                  onClick={() => {
                    if (!active) setCursor(sequence.findIndex((entry) => entry.stage === index));
                  }}
                  sx={{
                    p: { xs: 1, sm: 1.5 }, gap: 0.25, flexDirection: 'column', alignItems: 'flex-start',
                    justifyContent: 'flex-start', textAlign: 'left', textTransform: 'none', lineHeight: 1.3,
                    borderColor: active ? 'primary.main' : 'divider',
                    bgcolor: active ? 'action.selected' : 'background.paper',
                  }}
                >
                  <Typography component="span" variant="caption" color={active ? 'primary.main' : 'text.secondary'}>0{index + 1}</Typography>
                  <Typography component="span" variant="subtitle2">{stage.label}</Typography>
                  <Typography component="span" variant="caption" color="text.secondary">
                    {active && index === 1 ? reviewComponent : stage.description[trial.kind]}
                  </Typography>
                </Button>
              );
            })}
          </Box>
          <Card variant="outlined">
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1}
              sx={{ p: { xs: 2, sm: 2.5 }, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' } }}
            >
              <Stack aria-live="polite" sx={{ minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary">
                  Step {cursor + 1} of {sequence.length} · {stages[step.stage].label}
                </Typography>
                <Typography component="h3" variant="h6" sx={{ overflowWrap: 'anywhere' }}>
                  {step.event?.title ?? stages[step.stage].label}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={1}>
                <Button variant="outlined" disabled={cursor === 0} onClick={() => setCursor(cursor - 1)}>Previous</Button>
                <Button variant="contained" disableElevation disabled={cursor === sequence.length - 1} onClick={() => setCursor(cursor + 1)}>Next</Button>
              </Stack>
            </Stack>
            <LinearProgress
              aria-label="Replay progress"
              variant="determinate"
              value={(cursor + 1) / sequence.length * 100}
            />
            <Stack sx={{ p: { xs: 2, sm: 2.5 } }} spacing={2}>
              {step.stage === 0 && <TaskInput trial={trial} />}
              {step.stage === 1 && (
                <>
                  {step.eventIndex !== undefined && (
                    <>
                      <TextField
                        select
                        id={`${id}-event`}
                        fullWidth
                        size="small"
                        label="Recorded event"
                        value={step.eventIndex}
                        onChange={(event) => setCursor(Number(event.target.value) + 1)}
                      >
                        {trial.steps.map((event, i) => (
                          <MenuItem key={i} value={i} sx={{ whiteSpace: 'normal' }}>{i + 1}. {event.title}</MenuItem>
                        ))}
                      </TextField>
                      <Divider />
                    </>
                  )}
                  <EventPayload key={cursor} event={step.event} />
                </>
              )}
              {step.stage === 2 && <FinalPlan trial={trial} />}
              {step.stage === 3 && <Grade trial={trial} />}
            </Stack>
          </Card>
        </>
      )}
    </Stack>
  );
}
