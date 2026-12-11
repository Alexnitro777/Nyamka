import {
  ChatInputCommandInteraction,
  EmbedBuilder,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';
import { GuildConfig, SlashCommand } from '../types';
import { getMarriage, getPartnerId } from '../marriageStore';

const DAY_MS = 24 * 60 * 60 * 1000;

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('брак')
    .setDescription('Показать информацию о браке пользователя.')
    .addUserOption((opt) =>
      opt
        .setName('пользователь')
        .setDescription('Пользователь, чей брак вы хотите посмотреть')
        .setRequired(false),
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

    const target = interaction.options.getUser('пользователь') ?? interaction.user;
    const record = await getMarriage(interaction.guildId, target.id);

    if (!record) {
      await interaction.reply({
        content: `<@${target.id}> не состоит в браке.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const partnerId = getPartnerId(record, target.id);
    const unixSeconds = Math.floor(record.marriedAt / 1000);
    const days = Math.max(0, Math.floor((Date.now() - record.marriedAt) / DAY_MS));
    const duration = `${days} дн.`;
    const member = await interaction.guild?.members.fetch(target.id).catch(() => null);
    const avatarUrl = member?.displayAvatarURL() ?? target.displayAvatarURL();

    const embed = new EmbedBuilder()
      .setColor(0xff7fa5)
      .setTitle('💍 Информация о браке')
      .setThumbnail(avatarUrl)
      .setDescription(`<@${target.id}> в браке с <@${partnerId}>.`)
      .addFields(
        { name: '📅 Дата заключения', value: `<t:${unixSeconds}:D>`, inline: true },
        { name: '⏳ В браке', value: duration, inline: true },
      );

    await interaction.reply({ embeds: [embed] });
  },
};

export default command;
