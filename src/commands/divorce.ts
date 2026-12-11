import {
  ChatInputCommandInteraction,
  EmbedBuilder,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';
import { GuildConfig, SlashCommand } from '../types';
import { deleteMarriage, getMarriage, getPartnerId } from '../marriageStore';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('развенчаться')
    .setDescription('Расторгнуть брак с выбранным пользователем.')
    .addUserOption((opt) =>
      opt
        .setName('пользователь')
        .setDescription('Пользователь, с которым вы хотите расторгнуть брак')
        .setRequired(true),
    ) as unknown as SlashCommand['data'],

  access: 'public',

  async execute(interaction: ChatInputCommandInteraction, _gc: GuildConfig): Promise<void> {
    if (!interaction.guildId) {
      await interaction.reply({
        content: 'Эта команда доступна только на сервере.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const target = interaction.options.getUser('пользователь', true);
    const initiator = interaction.user;

    const record = await getMarriage(interaction.guildId, initiator.id);
    if (!record || getPartnerId(record, initiator.id) !== target.id) {
      await interaction.reply({
        content: `Вы не состоите в браке с <@${target.id}>.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await deleteMarriage(interaction.guildId, initiator.id, target.id);

    const embed = new EmbedBuilder()
      .setColor(0x888888)
      .setTitle('💔 Брак расторгнут')
      .setDescription(`<@${initiator.id}> и <@${target.id}> больше не в браке.`);

    await interaction.reply({ embeds: [embed] });
  },
};

export default command;
