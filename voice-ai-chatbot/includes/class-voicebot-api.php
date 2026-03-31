<?php
if (!defined('ABSPATH')) exit;

class VoiceBot_API {

    private $api_key;
    private $vector_store_id = ""; // optional

    public function __construct() {

        // Load API key from wp-config.php
        if (defined('VOICEBOT_OPENAI_KEY')) {
            $this->api_key = VOICEBOT_OPENAI_KEY;
        } else {
            error_log("VOICEBOT ERROR: API key constant not found.");
        }

        add_action('rest_api_init', [$this, 'register_routes']);
    }

    public function register_routes() {
        register_rest_route('voicebot/v1', '/query', [
            'methods' => 'GET',
            'callback' => [$this, 'handle_query'],
            'permission_callback' => '__return_true'
        ]);
    }

    public function handle_query($request) {

        if (!$this->api_key) {
            return ["answer" => "OpenAI API key missing."];
        }

        $query   = sanitize_text_field($request['text']);
        $contact = sanitize_text_field($request['contact'] ?? '');

        if (!$contact) {
            return ['ask' => 'contact', 'message' => 'Please provide your email OR 10-digit phone number.'];
        }

        if (is_email($contact)) {
            $type = "email";
        } elseif (preg_match('/^[0-9]{10}$/', $contact)) {
            $type = "phone";
        } else {
            return ['ask' => 'contact', 'message' => 'Invalid contact provided.'];
        }

        // Collect relevant posts
        $posts = get_posts([
            'post_type' => ['post', 'page'],
            'posts_per_page' => 8,
            's' => $query,
        ]);

        $context = '';
        foreach ($posts as $p) {
            $context .= strip_tags($p->post_title . ' - ' . $p->post_content) . "\n";
        }

        if (!$context) {
            $context = "No relevant information found on this website.";
        }

        // Prepare OpenAI prompt
        $payload = [
            'model' => 'gpt-4o-mini',
            'messages' => [
                [
                    'role' => 'system',
                    'content' => 'Answer ONLY using the website content.'
                ],
                [
                    'role' => 'user',
                    'content' => "Content:\n$context\n\nQuestion:\n$query"
                ]
            ]
        ];

        // Send request
        $response = wp_remote_post(
            'https://api.openai.com/v1/chat/completions',
            [
                'headers' => [
                    'Authorization' => 'Bearer ' . $this->api_key,
                    'Content-Type'  => 'application/json',
                ],
                'body' => wp_json_encode($payload),
                'timeout' => 20,
            ]
        );

        if (is_wp_error($response)) {
            return ['answer' => 'Error connecting to OpenAI.'];
        }

        $data = json_decode(wp_remote_retrieve_body($response), true);

        if (isset($data['error'])) {
            return ['answer' => "OpenAI Error: " . $data['error']['message']];
        }

        if (empty($data['choices'][0]['message']['content'])) {
            return ['answer' => "No response from AI."];
        }

        $answer = $data['choices'][0]['message']['content'];

        return [
            'answer'  => $answer,
            'contact' => $contact
        ];
    }
}

new VoiceBot_API();