import { validate, type State } from './model';
export const tools = [
  'get_projects',
  'get_project_context',
  'get_my_tasks',
  'get_messages',
  'send_message',
  'reply_to_message',
  'acknowledge_task',
  'update_task_status',
  'submit_result',
  'request_review',
  'get_project_files',
  'add_project_note',
  'get_agent_directory',
];
type Grant = {
  agent: string;
  projects: string[];
  permissions: string[];
  expires: number;
  revoked: boolean;
};
export function dispatch(input: State, grant: Grant, tool: string, args: any) {
  const deny = () => {
    throw Error('Forbidden');
  };
  const state = validate(input);
  const agent = state.agents.find(
    (a) => a.id === grant.agent && a.status === 'Ръчно' && !a.archived,
  );
  if (
    !agent ||
    grant.revoked ||
    !(grant.expires > Date.now()) ||
    !tools.includes(tool) ||
    !grant.permissions.includes(tool)
  )
    return deny();
  const projects = state.projects.filter(
    (x) => !x.archived && grant.projects.includes(String(x.id)),
  );
  const project = projects.find((x) => x.id === args.project);
  const scoped = (x: any) => !x.archived && projects.some((p) => p.id === x.project);
  const queue = state.tasks.filter((x) => scoped(x) && x.agent === grant.agent && !x.template);
  const channels = state.channels.filter(
    (x) => scoped(x) && String(x.members).split(',').includes(grant.agent),
  );
  const channel = channels.find((c) => c.id === args.channel);
  const messages = state.messages.filter((x) => channel && x.channel === channel.id);
  const task = queue.find((t) => t.id === args.task);
  const now = new Date().toISOString();
  switch (tool) {
    case 'get_projects':
      return { value: projects.map(({ id, title, status }) => ({ id, title, status })) };
    case 'get_project_context':
      return project ? { value: project } : deny();
    case 'get_my_tasks':
      return { value: queue };
    case 'get_messages':
      return channel ? { value: messages.slice(-40) } : deny();
    case 'get_project_files':
      return project
        ? {
            value: state.files.filter(
              (x) =>
                scoped(x) &&
                x.project === project.id &&
                (!x.task || queue.some((t) => t.id === x.task)),
            ),
          }
        : deny();
    case 'get_agent_directory':
      return {
        value: state.agents
          .filter(
            (a) =>
              !a.archived &&
              channels.some((c) => String(c.members).split(',').includes(String(a.id))),
          )
          .map(({ id, title, role }) => ({ id, title, role })),
      };
  }
  if (typeof args.requestId !== 'string' || !/^[-\w]{12,64}$/.test(args.requestId)) return deny();
  const key = grant.agent + '_' + args.requestId;
  const history = input.history || [];
  if (history.some((h) => h.request === key) || state.messages.some((m) => m.id === key))
    return { value: { duplicate: true } };
  if (
    history.filter((h) => h.actor === grant.agent && Date.now() - Date.parse(h.at) < 60000)
      .length >= 5
  )
    return deny();
  const text = typeof args.text === 'string' ? args.text.trim() : '';
  let k = 'tasks',
    target = task;
  if (tool === 'send_message' || tool === 'reply_to_message') {
    if (!channel || !text || messages.slice(-2).filter((m) => m.author === grant.agent).length >= 2)
      return deny();
    if (
      tool === 'reply_to_message' &&
      !messages.some((x) => x.id === args.reply && x.author !== grant.agent)
    )
      return deny();
    if (
      messages.some(
        (x) =>
          x.notes === text &&
          x.author === grant.agent &&
          Date.now() - Date.parse(String(x.created)) < 60000,
      )
    )
      return deny();
    k = 'messages';
    target = {
      id: key,
      title: text.slice(0, 100),
      notes: text,
      channel: String(channel.id),
      author: grant.agent,
      reply: tool === 'reply_to_message' ? args.reply : '',
      created: now,
      url: args.url || '',
    };
    state.messages.push(target!);
  } else if (tool === 'add_project_note') {
    if (!project || !text) return deny();
    k = 'projects';
    target = project;
    project.notes = String(project.notes || '') + '\n[' + grant.agent + '] ' + text;
  } else {
    if (!task || !['Нова', 'В работа', 'Блокирана', 'За корекция'].includes(String(task.status)))
      return deny();
    if (tool === 'acknowledge_task') task.status = 'В работа';
    else if (
      tool === 'update_task_status' &&
      ['В работа', 'Блокирана', 'За преглед'].includes(args.status)
    )
      task.status = args.status;
    else if (tool === 'submit_result' && typeof args.url === 'string' && args.url) {
      task.url = args.url;
      task.status = 'За преглед';
    } else if (tool === 'request_review') task.status = 'За преглед';
    else return deny();
    task.updated = now;
  }
  const next = validate(state);
  next.history = [
    {
      k,
      id: target!.id,
      title: target!.title,
      at: now,
      action: tool,
      actor: grant.agent,
      request: key,
    },
    ...history,
  ].slice(0, 100);
  return { value: { accepted: true }, next };
}

export { catalog as remoteTools, execute as remoteCall } from './remote-tools';
