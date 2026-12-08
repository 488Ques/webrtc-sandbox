package main

import (
	"context"
	"log"
	"maps"
	"net/http"
	"slices"
	"sync"
	"time"

	"github.com/coder/websocket"
)

type safeClientSet struct {
	clients map[*websocket.Conn]struct{}
	mu      sync.Mutex
}

func (cs *safeClientSet) add(conn *websocket.Conn) {
	cs.mu.Lock()
	defer cs.mu.Unlock()

	cs.clients[conn] = struct{}{}
}

func (cs *safeClientSet) remove(conn *websocket.Conn) {
	cs.mu.Lock()
	defer cs.mu.Unlock()

	delete(cs.clients, conn)
}

func (cs *safeClientSet) list() []*websocket.Conn {
	cs.mu.Lock()
	defer cs.mu.Unlock()

	return slices.Collect(maps.Keys(cs.clients))
}

var clientSet = safeClientSet{
	clients: make(map[*websocket.Conn]struct{}),
}

func wsHandler(w http.ResponseWriter, r *http.Request) {
	conn, err := websocket.Accept(w, r, nil)
	if err != nil {
		log.Printf("failed to open websocket connection: %v", err)
		return
	}
	defer conn.CloseNow()

	clientSet.add(conn)
	defer clientSet.remove(conn)

	for {
		// err = echo(context.Background(), conn)
		err = relay(context.Background(), conn)

		if websocket.CloseStatus(err) == websocket.StatusNormalClosure {
			return
		}

		if err != nil {
			log.Printf("failed to relay: %v", err)
			return
		}
	}
}

func relay(ctx context.Context, conn *websocket.Conn) error {
	messageType, data, err := conn.Read(ctx)
	if err != nil {
		return err
	}

	clients := clientSet.list()

	for _, client := range clients {
		if client != conn {
			writeCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
			err = client.Write(writeCtx, messageType, data)
			cancel()
			if err != nil {
				log.Printf("failed to write from %v to %v", conn, client)
			}
		}
	}

	return nil
}

func main() {
	fs := http.FileServer(http.Dir("./static"))

	http.Handle("/", fs)
	http.HandleFunc("/ws", wsHandler)

	log.Print("Listening on :3000...")
	err := http.ListenAndServe(":3000", nil)
	if err != nil {
		log.Fatal(err)
	}
}
