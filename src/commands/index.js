const commands = [
  ...require('./player'),
  ...require('./stats'),
  ...require('./server'),
  ...require('./staff')
];

module.exports = {
  byName: new Map(commands.map((command) => [command.data.name, command])),
  json: commands.map((command) => command.data.toJSON())
};
