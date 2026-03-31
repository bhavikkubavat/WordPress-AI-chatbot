<?php
/**
 * Plugin Name: Voice AI Chatbot
 * Description: Voice-enabled AI chatbot that answers using your website content.
 * Version: 1.0
 * Author: Bhavik Kumar
 */

if (!defined('ABSPATH')) exit;

define('VOICEBOT_PATH', plugin_dir_path(__FILE__));
define('VOICEBOT_URL', plugin_dir_url(__FILE__));

require_once VOICEBOT_PATH . 'includes/class-voicebot-api.php';

add_action('wp_enqueue_scripts', function () {
    wp_enqueue_script('voicebot-js', VOICEBOT_URL . 'js/voicebot.js', ['jquery'], '1.0', true);

    wp_localize_script('voicebot-js', 'voicebot_ajax', [
        'rest_url' => esc_url(rest_url('voicebot/v1/query')),
        'nonce' => wp_create_nonce('wp_rest'),
    ]);

    wp_enqueue_style('voicebot-css', VOICEBOT_URL . 'css/voicebot.css');
});

add_action('wp_footer', function () {
    echo '
    <div id="voicebot-widget">

        <div id="voicebot-buttons-row">
            <button id="voicebot-mic">🎤</button>
            <button id="voicebot-stop">⏹</button>
        </div>

        <div id="voicebot-chatbox">

            <div id="voicebot-chat-header">
                AI Assistant
                <span id="voicebot-close">✖</span>
            </div>

            <div id="voicebot-chat-body">
                <div id="voicebot-output"></div>
            </div>

        </div>

    </div>';
});